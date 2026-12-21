import {
  cellCenter,
  cellOf,
  distanceToCellCenter,
  parseGridId,
  unproject,
  type LocationInput,
} from '@echo/shared';
import { sql } from 'drizzle-orm';
import { writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';

import { memos, reviewQueue } from '../db/schema';
import { createGeminiModerator } from '../moderation/gemini';
import { createModerationPipeline } from '../moderation/pipeline';
import {
  BASE_GRID_ID,
  closeDb,
  createHarness,
  HERE,
  HOUR,
  MINUTE,
  withRollback,
} from '../test/harness';

/**
 * 최종보고서 "평가 결과"용 시뮬레이션. SIM_OUT 환경변수가 있을 때만 돌고 결과를 JSON으로 씁니다.
 *   SIM_OUT=/path/result.json pnpm --filter @echo/api exec vitest run src/evaluation
 * 난수는 시드 고정이라 다시 돌려도 같은 입력을 씁니다.
 */
const OUT = process.env.SIM_OUT;
const results: Record<string, unknown> = {};
afterAll(async () => {
  if (OUT) writeFileSync(OUT, JSON.stringify(results, null, 2));
  await closeDb();
});

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const APP_TABLES = [
  'users',
  'social_accounts',
  'auth_sessions',
  'memos',
  'thread_participants',
  'memo_requests',
  'review_queue',
  'moderation_logs',
  'notifications',
];

const run = OUT ? describe : describe.skip;
const LONG = 10 * 60 * 1000;

run('보고서 시뮬레이션', () => {
  it(
    '1. 위치 보호: 무작위 좌표 500곳에서 작성·조회 후 DB·로그·응답에 좌표가 남지 않는다',
    () =>
      withRollback(async (db) => {
        const random = rng(1);
        const lines: string[] = [];
        const h = createHarness(db, { logStream: { write: (l: string) => void lines.push(l) } });
        const N = 500;
        const points: LocationInput[] = [];
        const responses: string[] = [];
        let created = 0;
        let requests = 0;
        for (let i = 0; i < N; i += 1) {
          // 서울 도심 약 20km × 15km 범위
          const location = {
            latitude: 37.48 + random() * 0.14,
            longitude: 126.88 + random() * 0.22,
            accuracy: 5 + Math.floor(random() * 50),
          };
          points.push(location);
          const user = await h.login();
          const res = await user.createMemo(`위치 보호 시뮬레이션 ${i}`, location);
          requests += 1;
          if (res.status === 201) created += 1;
          responses.push(JSON.stringify(res.body));
          const { gridId, id } = res.body.data.memo;
          for (const [path, body] of [
            ['/memos/nearby', { location }],
            ['/memos/in-cell', { gridId, location }],
            [`/memos/${id}/view`, { location }],
          ] as const) {
            const r = await user.post(path, body);
            requests += 1;
            responses.push(JSON.stringify(r.body));
          }
        }

        const columns = await db.execute<{ table_name: string; column_name: string }>(
          sql`select table_name, column_name from information_schema.columns
              where table_schema = 'public' and table_name in ${APP_TABLES}`,
        );
        const coordColumns = columns.rows.filter((c) =>
          /lat|lng|lon|coord|geom|geog|point|position/i.test(c.column_name),
        );

        const dump: string[] = [];
        for (const table of APP_TABLES) {
          const rows = await db.execute(sql`select * from ${sql.identifier(table)}`);
          dump.push(JSON.stringify(rows.rows));
        }
        const stored = dump.join('\n');
        const logged = lines.join('\n');
        const returnedRaw = responses.join('\n');
        // 지도 핀용 격자 중심점(공개 값)은 사용자 좌표가 아니므로 빼고 검사합니다.
        const centerPattern = /"center":\{"latitude":[-\d.]+,"longitude":[-\d.]+\}/g;
        const centersInResponses = (returnedRaw.match(centerPattern) ?? []).length;
        const returned = returnedRaw.replace(centerPattern, '');

        // 소수 4자리(약 10m)까지 일치하면 좌표가 남은 것으로 봅니다.
        const fragments = points.flatMap((p) => [p.latitude.toFixed(4), p.longitude.toFixed(4)]);
        const hits = { db: 0, log: 0, response: 0 };
        for (const f of fragments) {
          if (stored.includes(f)) hits.db += 1;
          if (logged.includes(f)) hits.log += 1;
          if (returned.includes(f)) hits.response += 1;
        }
        const storedGridIds = (await db.select({ g: memos.gridId }).from(memos)).map((r) => r.g);
        const gridIdOk = storedGridIds.every((g) => g !== null && parseGridId(g) !== null);

        results.locationProtection = {
          points: N,
          requests,
          memosCreated: created,
          coordinateColumns: coordColumns.length,
          tablesChecked: APP_TABLES.length,
          coordinateFragmentsChecked: fragments.length,
          hits,
          centersInResponses,
          logLines: lines.length,
          storedGridIdsOnly: gridIdOk,
          sampleGridId: storedGridIds[0],
        };
        expect(coordColumns).toHaveLength(0);
        expect(hits).toEqual({ db: 0, log: 0, response: 0 });
      }),
    LONG,
  );

  it(
    '2-1. 근접 열람: 칸 안·경계·인접 칸·먼 곳 1,200지점에서 목록·상세 접근 판정',
    () =>
      withRollback(async (db) => {
        const random = rng(2);
        const h = createHarness(db);
        const author = await h.login();
        const memo = await author.createMemo('근접 열람 시뮬레이션');
        const memoId = memo.body.data.memo.id as string;
        const target = cellOf(HERE);
        const reader = await h.login();

        // 격자 안 좌표(0~100m) 기준으로 지점을 만듭니다.
        const groups: Record<string, () => { x: number; y: number }> = {
          '같은 칸 안': () => ({ x: random() * 100, y: random() * 100 }),
          '칸 경계 1m 이내 (안쪽·바깥쪽)': () => {
            const side = Math.floor(random() * 4);
            const along = random() * 100;
            const offset = (random() < 0.5 ? -1 : 1) * (0.05 + random() * 0.95);
            const edge = side % 2 === 0 ? 0 : 100;
            const v = edge + offset;
            return side < 2 ? { x: v, y: along } : { x: along, y: v };
          },
          '인접 8칸': () => {
            let c = 0;
            let r = 0;
            while (c === 0 && r === 0) {
              c = Math.floor(random() * 3) - 1;
              r = Math.floor(random() * 3) - 1;
            }
            return { x: c * 100 + random() * 100, y: r * 100 + random() * 100 };
          },
          '150~350m 떨어진 곳': () => {
            for (;;) {
              const x = -300 + random() * 700;
              const y = -300 + random() * 700;
              if (x < -100 || x > 200 || y < -100 || y > 200) return { x, y };
            }
          },
        };
        const sizes: Record<string, number> = {
          '같은 칸 안': 300,
          '칸 경계 1m 이내 (안쪽·바깥쪽)': 200,
          '인접 8칸': 300,
          '150~350m 떨어진 곳': 400,
        };

        const matrix = { tp: 0, tn: 0, fp: 0, fn: 0 };
        const byGroup: Record<
          string,
          { points: number; expectedAllowed: number; allowed: number; mismatches: number }
        > = {};
        let leaked = 0;
        let nearbyBodyLeaks = 0;
        let nearbyChecks = 0;
        const accuracyCases = { lowAccuracyRequests: 0, lowAccuracyRejected: 0 };
        let total = 0;

        for (const [group, make] of Object.entries(groups)) {
          const g = (byGroup[group] = { points: 0, expectedAllowed: 0, allowed: 0, mismatches: 0 });
          for (let i = 0; i < sizes[group]!; i += 1) {
            const local = make();
            const p = unproject({
              x: target.column * 100 + local.x,
              y: target.row * 100 + local.y,
            });
            // 10%는 GPS 오차가 기준(65m)보다 큰 경우
            const lowAccuracy = random() < 0.1;
            const location = {
              ...p,
              accuracy: lowAccuracy
                ? 66 + Math.floor(random() * 100)
                : 5 + Math.floor(random() * 60),
            };
            const sameCell = cellOf(location).gridId === BASE_GRID_ID;
            const expected =
              sameCell && distanceToCellCenter(location, target) <= 100 && !lowAccuracy;

            const list = await reader.post('/memos/in-cell', { gridId: BASE_GRID_ID, location });
            const view = await reader.post(`/memos/${memoId}/view`, { location });
            const allowed = list.status === 200 && view.status === 200;
            if (!allowed) {
              const denied = JSON.stringify(list.body) + JSON.stringify(view.body);
              if (denied.includes('근접 열람')) leaked += 1;
            }
            if (lowAccuracy) {
              accuracyCases.lowAccuracyRequests += 1;
              if (list.body?.error?.code === 'LOCATION_ACCURACY_LOW') {
                accuracyCases.lowAccuracyRejected += 1;
              }
            }
            if (total % 10 === 0) {
              nearbyChecks += 1;
              const nearby = await reader.post('/memos/nearby', { location });
              if (JSON.stringify(nearby.body).includes('근접 열람')) nearbyBodyLeaks += 1;
            }
            total += 1;

            g.points += 1;
            if (expected) g.expectedAllowed += 1;
            if (allowed) g.allowed += 1;
            if (allowed !== expected) g.mismatches += 1;
            if (allowed && expected) matrix.tp += 1;
            else if (!allowed && !expected) matrix.tn += 1;
            else if (allowed) matrix.fp += 1;
            else matrix.fn += 1;
          }
        }
        results.proximity = {
          points: total,
          center: cellCenter(target),
          matrix,
          accuracy: (matrix.tp + matrix.tn) / total,
          bodyLeaksWhenDenied: leaked,
          nearbyChecks,
          nearbyBodyLeaks,
          accuracyCases,
          byGroup,
        };
        expect(matrix.fp).toBe(0);
        expect(matrix.fn).toBe(0);
        expect(leaked).toBe(0);
      }),
    LONG,
  );

  it(
    '2-2. 휘발: 메모 200개에 무작위 답장 일정을 주고 만료 시각과 만료 후 비공개를 확인한다',
    () =>
      withRollback(async (db) => {
        const random = rng(3);
        const h = createHarness(db);
        // 시계를 하루 이상 돌리므로 요청마다 같은 사용자로 새 토큰을 받습니다.
        const as = (id: string) => h.login(id);
        const N = 200;
        const stats = {
          memos: N,
          repliesPublished: 0,
          expiryMatches: 0,
          visibleBeforeExpiry: 0,
          goneAfterExpiry: 0,
          notInListAfterExpiry: 0,
          replyRejectedAfterExpiry: 0,
          cappedAt72h: 0,
          maxLifetimeHours: 0,
          minLifetimeHours: Infinity,
        };
        const lifetimes: number[] = [];
        for (let i = 0; i < N; i += 1) {
          const authorId = `sim-author-${i}`;
          const replierId = `sim-replier-${i}`;
          const t0 = h.clock.now().getTime();
          const res = await (await as(authorId)).createMemo(`휘발 시뮬레이션 ${i}`);
          const memoId = res.body.data.memo.id as string;
          let expected = t0 + 24 * HOUR;
          const max = t0 + 72 * HOUR;
          // 메모마다 답장 활발도를 달리합니다: 답장 간격 평균 0.5~6시간
          const meanGap = (0.5 + random() * 5.5) * HOUR;
          // 20%는 답장이 하나도 달리지 않는 메모
          const maxReplies = random() < 0.2 ? 0 : 40;
          for (let r = 0; r < maxReplies; r += 1) {
            const step = Math.floor(random() * 2 * meanGap);
            if (h.clock.now().getTime() + step >= expected) break;
            h.clock.advance(step);
            const reply = await (await as(replierId)).reply(memoId, `답장 ${r}`);
            if (reply.status !== 201) throw new Error(`reply ${reply.status}`);
            stats.repliesPublished += 1;
            expected = Math.min(expected + 3 * HOUR, max);
          }
          const [row] = await db
            .select()
            .from(memos)
            .where(sql`${memos.id} = ${memoId}`);
          if (row!.expiresAt.getTime() === expected) stats.expiryMatches += 1;
          if (expected === max) stats.cappedAt72h += 1;
          const hours = (expected - t0) / HOUR;
          lifetimes.push(hours);
          stats.maxLifetimeHours = Math.max(stats.maxLifetimeHours, hours);
          stats.minLifetimeHours = Math.min(stats.minLifetimeHours, hours);

          // 만료 1초 전에는 보이고, 만료 시각이 되면 정리 작업 없이도 사라져야 합니다.
          h.clock.advance(expected - h.clock.now().getTime() - 1000);
          const before = await (
            await as(replierId)
          ).post(`/memos/${memoId}/view`, { location: HERE });
          if (before.status === 200) stats.visibleBeforeExpiry += 1;
          h.clock.advance(1000);
          const reader = await as(replierId);
          const after = await reader.post(`/memos/${memoId}/view`, { location: HERE });
          if (after.status === 410 && after.body.error.code === 'MEMO_GONE')
            stats.goneAfterExpiry += 1;
          const list = await reader.post('/memos/in-cell', {
            gridId: BASE_GRID_ID,
            location: HERE,
          });
          if (list.status !== 200) throw new Error(`in-cell ${list.status}`);
          const inList = list.body.data.items.some((m: { id: string }) => m.id === memoId);
          if (!inList) stats.notInListAfterExpiry += 1;
          const late = await reader.reply(memoId, '만료 후 답장');
          if (late.status >= 400 && late.status !== 401) stats.replyRejectedAfterExpiry += 1;
          h.clock.advance(MINUTE);
        }
        const sorted = [...lifetimes].sort((a, b) => a - b);
        results.ephemerality = {
          ...stats,
          avgLifetimeHours: lifetimes.reduce((a, b) => a + b, 0) / N,
          medianLifetimeHours: sorted[Math.floor(N / 2)],
          lifetimeBuckets: {
            '24h (답장 없음)': lifetimes.filter((x) => x === 24).length,
            '24h 초과 ~ 48h': lifetimes.filter((x) => x > 24 && x <= 48).length,
            '48h 초과 ~ 72h 미만': lifetimes.filter((x) => x > 48 && x < 72).length,
            '72h (상한)': lifetimes.filter((x) => x === 72).length,
          },
        };
        expect(stats.expiryMatches).toBe(N);
        expect(stats.visibleBeforeExpiry).toBe(N);
        expect(stats.goneAfterExpiry).toBe(N);
        expect(stats.notInListAfterExpiry).toBe(N);
      }),
    LONG,
  );

  it(
    '3. 판정 실패 시 비공개: AI 장애 7유형 × 50건이 모두 보류되고 72시간 뒤에도 공개되지 않는다',
    () =>
      withRollback(async (db) => {
        const reply = (text: string) =>
          new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
        const failures: Record<string, typeof fetch | null> = {
          'AI 키 없음': null,
          'HTTP 500 서버 오류': async () => new Response('err', { status: 500 }),
          'HTTP 429 호출 한도 초과': async () => new Response('err', { status: 429 }),
          '네트워크 끊김': async () => {
            throw new TypeError('fetch failed');
          },
          '시간 초과': (_url, init) =>
            new Promise((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
            }),
          'JSON 형식 오류': async () => reply('publish 입니다'),
          '정의되지 않은 판정값': async () => reply('{"verdict":"approved","categories":[]}'),
        };
        const PER = 50;
        const h = createHarness(db);
        const rows: Record<string, { cases: number; held: number; published: number }> = {};
        let k = 0;
        for (const [name, fetchImpl] of Object.entries(failures)) {
          const ai = fetchImpl
            ? createGeminiModerator({
                apiKey: 'k',
                model: 'gemini-sim',
                timeoutMs: 20,
                fetch: fetchImpl,
              })
            : null;
          const pipeline = createModerationPipeline(ai);
          rows[name] = { cases: PER, held: 0, published: 0 };
          for (let i = 0; i < PER; i += 1) {
            const text = `판정 실패 시뮬레이션 ${k} 오늘 날씨 좋네요`;
            k += 1;
            const outcome = await pipeline({ subject: 'memo', text });
            h.moderation.set(outcome);
            const user = await h.login();
            const res = await user.createMemo(text);
            if (res.status === 202 && res.body.data.status === 'held') rows[name].held += 1;
            if (res.status === 201) rows[name].published += 1;
          }
        }
        const total = Object.keys(failures).length * PER;
        const queued = (await db.select().from(reviewQueue)).length;
        const publicBefore = (await db.select().from(memos)).length;

        // 72시간이 지나도 자동 공개되지 않는지
        h.clock.advance(72 * HOUR);
        const reader = await h.login();
        const list = await reader.post('/memos/in-cell', { gridId: BASE_GRID_ID, location: HERE });
        const nearby = await reader.post('/memos/nearby', { location: HERE });
        const publicAfter = (await db.select().from(memos)).length;

        results.failClosed = {
          perType: PER,
          total,
          rows,
          reviewQueue: queued,
          publicMemosBefore: publicBefore,
          publicMemosAfter72h: publicAfter,
          inCellItemsAfter72h: list.body.data.items.length,
          nearbyCellsAfter72h: nearby.body.data.cells.length,
        };
        expect(queued).toBe(total);
        expect(publicAfter).toBe(0);
      }),
    LONG,
  );
});
