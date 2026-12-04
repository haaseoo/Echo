import { memoPageSchema, memoSchema, nearbyResponseSchema } from '@echo/shared';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

import { memos, notifications, reviewQueue } from '../db/schema';
import { runCleanup } from '../jobs/cleanup';
import {
  BASE_CENTER,
  BASE_GRID_ID,
  closeDb,
  createHarness,
  DAY,
  FAR_AWAY,
  HERE,
  HERE_EDGE,
  HOUR,
  MINUTE,
  NEXT_CELL,
  withRollback,
} from '../test/harness';

afterAll(closeDb);

describe('메모 작성', () => {
  it('게시 판정이면 공개하고, 작성 날짜만·시 단위 만료 시각만 응답한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const res = await user.createMemo('  3층 창가 자리 비었어요  ', HERE_EDGE, randomUUID(), {
        scrapAllowed: false,
      });

      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe('published');
      const memo = memoSchema.strict().parse(res.body.data.memo);
      expect(memo).toMatchObject({
        body: '3층 창가 자리 비었어요',
        isMine: true,
        scrapAllowed: false,
        edited: false,
        createdDate: '2026-11-07',
        expiresAt: '2026-11-08T03:00:00.000Z',
        gridId: BASE_GRID_ID,
      });
      expect(memo.nickname).toMatch(/^\S.* \S+$/);
    }));

  it('스크랩 허용은 기본으로 켜져 있다', () =>
    withRollback(async (db) => {
      const user = await createHarness(db).login();
      expect((await user.createMemo('기본값')).body.data.memo.scrapAllowed).toBe(true);
    }));

  it.each([
    ['빈 본문', '   ', 'MEMO_EMPTY'],
    ['100자 초과', '가'.repeat(101), 'MEMO_TOO_LONG'],
  ])('%s는 거절한다', (_name, body, code) =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const res = await (await h.login()).createMemo(body);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe(code);
      expect(h.moderation.calls).toHaveLength(0);
    }),
  );

  it('공백 포함 정확히 100자는 허용한다', () =>
    withRollback(async (db) => {
      const user = await createHarness(db).login();
      expect((await user.createMemo('가 '.repeat(50).slice(0, 100))).status).toBe(201);
    }));

  it('GPS 정확도가 부족하거나 서비스 지역 밖이면 거절한다', () =>
    withRollback(async (db) => {
      const user = await createHarness(db).login();
      const inaccurate = await user.createMemo('a', { ...HERE, accuracy: 80 });
      expect(inaccurate.body.error.code).toBe('LOCATION_ACCURACY_LOW');
      const tokyo = await user.createMemo('a', {
        latitude: 35.6762,
        longitude: 139.6503,
        accuracy: 5,
      });
      expect(tokyo.body.error.code).toBe('LOCATION_UNSUPPORTED');
    }));

  it('보류 판정은 공개하지 않고 비공개 검토함에만 저장한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      h.moderation.set({ verdict: 'hold', stage: 'error' });
      const res = await (await h.login()).createMemo('애매한 글');

      expect(res.status).toBe(202);
      expect(res.body).toEqual({ data: { status: 'held' } });
      expect(await db.select().from(memos)).toHaveLength(0);
      const [item] = await db.select().from(reviewQueue);
      expect(item).toMatchObject({ kind: 'memo', body: '애매한 글', gridId: BASE_GRID_ID });
    }));

  it('차단 판정은 사유 범주와 함께 거절하고 저장하지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      h.moderation.set({ verdict: 'block', categories: ['harassment'] });
      const res = await (await h.login()).createMemo('나쁜 글');

      expect(res.status).toBe(422);
      expect(res.body.error).toMatchObject({
        code: 'MODERATION_BLOCKED',
        categories: ['harassment'],
      });
      expect(await db.select().from(memos)).toHaveLength(0);
      expect(await db.select().from(reviewQueue)).toHaveLength(0);
    }));

  it('긴급차단은 게시하지 않고 작성자·운영자에게 범주만 담은 알림을 남긴다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      h.moderation.set({ verdict: 'emergency_block', categories: ['hate_threat'] });
      const res = await (await h.login()).createMemo('위협하는 글');

      expect(res.body.error.code).toBe('MODERATION_BLOCKED');
      expect(await db.select().from(memos)).toHaveLength(0);
      const rows = await db.select().from(notifications);
      expect(rows.map((row) => row.audience).sort()).toEqual(['operator', 'user']);
      expect(JSON.stringify(rows)).not.toContain('위협하는 글');
    }));

  it('같은 Idempotency-Key로 다시 보내면 새로 만들지 않고 같은 결과를 돌려준다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const key = randomUUID();
      const first = await user.createMemo('한 번만', HERE, key);
      const again = await user.createMemo('한 번만', HERE, key);

      expect(again.status).toBe(first.status);
      expect(again.body).toEqual(first.body);
      expect(await db.select().from(memos)).toHaveLength(1);
      expect(h.moderation.calls).toHaveLength(1);
    }));

  it('Idempotency-Key가 없으면 거절한다', () =>
    withRollback(async (db) => {
      const user = await createHarness(db).login();
      const res = await user.post('/memos', { body: 'a', location: HERE });
      expect(res.status).toBe(400);
    }));

  it('사용자별로 60초에 한 번만 작성할 수 있다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      expect((await user.createMemo('첫 글')).status).toBe(201);

      h.clock.advance(59 * 1000);
      const tooSoon = await user.createMemo('둘째 글');
      expect(tooSoon.status).toBe(429);
      expect(tooSoon.body.error).toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 1 });

      h.clock.advance(1000);
      expect((await user.createMemo('둘째 글')).status).toBe(201);
    }));

  it('내가 공개 중인 메모와 같은 본문은 다시 올릴 수 없다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const first = await user.createMemo('라떼 반값 행사해요');
      expect(first.status).toBe(201);

      h.clock.advance(60 * 1000);
      const again = await user.createMemo('  라떼 반값 행사해요  ');
      expect(again.status).toBe(422);
      expect(again.body.error).toMatchObject({ code: 'MEMO_DUPLICATE' });

      // 다른 사람은 같은 글을 쓸 수 있습니다.
      const other = await h.login();
      expect((await other.createMemo('라떼 반값 행사해요')).status).toBe(201);

      // 내 메모가 만료되면 다시 올릴 수 있습니다.
      await db
        .update(memos)
        .set({ expiresAt: h.clock.now() })
        .where(eq(memos.id, first.body.data.memo.id));
      expect((await user.createMemo('라떼 반값 행사해요')).status).toBe(201);
    }));

  it('차단·보류된 글은 생성 간격을 세지 않아 고쳐 바로 다시 쓸 수 있다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      h.moderation.set({ verdict: 'block', categories: ['profanity'] });
      expect((await user.createMemo('나쁜 글')).status).toBe(422);
      h.moderation.set({ verdict: 'hold', categories: [] });
      expect((await user.createMemo('애매한 글')).status).toBe(202);

      h.moderation.set({ verdict: 'publish', categories: [] });
      expect((await user.createMemo('고친 글')).status).toBe(201);
      expect((await user.createMemo('바로 또')).status).toBe(429);
    }));

  it('검토 중 오류가 나면 요청 기록과 생성 간격을 되돌려 다시 시도할 수 있다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const key = randomUUID();
      h.moderation.failOnce();
      const failed = await user.createMemo('실패', HERE, key);
      expect(failed.status).toBe(500);
      expect(failed.body.error.code).toBe('INTERNAL');

      // 같은 키로 바로 다시 보내도 생성 간격이나 중복 요청으로 막히지 않습니다.
      const retried = await user.createMemo('실패', HERE, key);
      expect(retried.status).toBe(201);
    }));
});

describe('위치 기반 열람', () => {
  async function seed(h: ReturnType<typeof createHarness>) {
    const author = await h.login();
    const created = await author.createMemo('같은 격자 메모');
    h.clock.advance(MINUTE);
    await author.createMemo('같은 격자 두 번째');
    return { author, memoId: created.body.data.memo.id as string };
  }

  it('같은 격자 안에서는 목록과 상세를 볼 수 있다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();

      const list = await reader.post('/memos/in-cell', {
        gridId: BASE_GRID_ID,
        location: HERE_EDGE,
      });
      expect(list.status).toBe(200);
      const page = memoPageSchema.parse(list.body.data);
      expect(page.items.map((memo) => memo.body)).toEqual(['같은 격자 두 번째', '같은 격자 메모']);
      expect(page.items.every((memo) => !memo.isMine)).toBe(true);

      const view = await reader.post(`/memos/${memoId}/view`, { location: HERE });
      expect(view.body.data.body).toBe('같은 격자 메모');
    }));

  it('인접 격자에서는 경계 바로 옆이어도 본문을 주지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();

      for (const location of [NEXT_CELL, FAR_AWAY]) {
        const list = await reader.post('/memos/in-cell', { gridId: BASE_GRID_ID, location });
        expect(list.status).toBe(403);
        expect(list.body.error.code).toBe('LOCATION_OUT_OF_RANGE');
        const view = await reader.post(`/memos/${memoId}/view`, { location });
        expect(view.status).toBe(403);
        expect(JSON.stringify(view.body)).not.toContain('같은 격자');
      }
    }));

  it('작성자도 장소를 벗어나면 공개 API로 본문을 볼 수 없다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { author, memoId } = await seed(h);
      expect((await author.post(`/memos/${memoId}/view`, { location: FAR_AWAY })).status).toBe(403);
    }));

  it('주변 조회는 격자 중심점과 개수만 주고 본문은 주지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      await seed(h);
      const reader = await h.login();

      const fromNext = await reader.post('/memos/nearby', { location: NEXT_CELL });
      const nearby = nearbyResponseSchema.parse(fromNext.body.data);
      expect(nearby.cells).toEqual([
        { gridId: BASE_GRID_ID, center: BASE_CENTER, count: 2, accessible: false },
      ]);
      expect(JSON.stringify(fromNext.body)).not.toContain('같은 격자');

      const fromHere = await reader.post('/memos/nearby', { location: HERE });
      expect(fromHere.body.data.cells[0].accessible).toBe(true);

      // 조회 범위(사방 10칸) 밖에서는 보이지 않습니다.
      const fromFar = await reader.post('/memos/nearby', { location: FAR_AWAY });
      expect(fromFar.body.data.cells).toEqual([]);
    }));

  it('목록은 페이지 단위로 이어서 조회한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      await seed(h);
      const reader = await h.login();
      const first = await reader.post('/memos/in-cell', {
        gridId: BASE_GRID_ID,
        location: HERE,
        limit: 1,
      });
      expect(first.body.data.items).toHaveLength(1);
      const second = await reader.post('/memos/in-cell', {
        gridId: BASE_GRID_ID,
        location: HERE,
        limit: 1,
        cursor: first.body.data.nextCursor,
      });
      expect(second.body.data.items[0].body).toBe('같은 격자 메모');
      expect(second.body.data.nextCursor).toBeNull();
    }));

  it('답장+반응 수가 2 이상인 메모 중 가장 많은 것을 첫 페이지에 featured로 준다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h); // '같은 격자 메모' (먼저 쓴 메모)
      const reader = await h.login();
      const list = () => reader.post('/memos/in-cell', { gridId: BASE_GRID_ID, location: HERE });

      // 반응 1개는 기준(2) 미만
      await reader.put(`/memos/${memoId}/reaction`, { location: HERE, kind: 'paw', active: true });
      expect((await list()).body.data.featured).toBeNull();

      // 답장 1개를 더해 합이 2가 되면 올라온다
      expect((await reader.reply(memoId, '저도요')).status).toBe(201);
      const page = memoPageSchema.parse((await list()).body.data);
      expect(page.featured?.id).toBe(memoId);
      // items는 최신순 그대로이며, 겹친 메모는 앱이 뺀다
      expect(page.items.map((memo) => memo.body)).toEqual(['같은 격자 두 번째', '같은 격자 메모']);

      // 다음 페이지에는 주지 않는다
      const next = await reader.post('/memos/in-cell', {
        gridId: BASE_GRID_ID,
        location: HERE,
        limit: 1,
        cursor: (
          await reader.post('/memos/in-cell', { gridId: BASE_GRID_ID, location: HERE, limit: 1 })
        ).body.data.nextCursor,
      });
      expect(next.body.data.featured).toBeNull();
    }));
});

describe('만료', () => {
  it('24시간이 지나면 정리 작업 전이라도 즉시 공개 조회에서 빠진다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const memoId = (await author.createMemo('곧 사라짐')).body.data.memo.id;

      // 액세스 토큰은 1시간이므로 시계를 옮긴 뒤 로그인합니다.
      h.clock.advance(24 * HOUR - 1);
      let reader = await h.login();
      expect((await reader.post(`/memos/${memoId}/view`, { location: HERE })).status).toBe(200);

      h.clock.advance(1);
      reader = await h.login();
      const view = await reader.post(`/memos/${memoId}/view`, { location: HERE });
      expect(view.status).toBe(410);
      expect(view.body.error.code).toBe('MEMO_GONE');
      const list = await reader.post('/memos/in-cell', { gridId: BASE_GRID_ID, location: HERE });
      expect(list.body.data.items).toEqual([]);
      expect((await reader.post('/memos/nearby', { location: HERE })).body.data.cells).toEqual([]);
    }));

  it('정리 작업은 만료 메모의 격자 연결을 지우고, 7일 뒤 행을 삭제한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const memoId = (await author.createMemo('정리 대상')).body.data.memo.id;

      h.clock.advance(DAY);
      await runCleanup(db, h.clock.now());
      const [unlinked] = await db.select().from(memos).where(eq(memos.id, memoId));
      expect(unlinked?.gridId).toBeNull();

      h.clock.advance(7 * DAY + 1);
      await runCleanup(db, h.clock.now());
      expect(await db.select().from(memos).where(eq(memos.id, memoId))).toHaveLength(0);
    }));
});

describe('수정과 삭제', () => {
  it('10분 안에는 수정할 수 있고, 다시 검토하며 공개 시간은 바뀌지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const created = (await user.createMemo('처음')).body.data.memo;

      h.clock.advance(9 * MINUTE);
      const edited = await user.patch(`/memos/${created.id}`, { body: '고친 내용' });
      expect(edited.status).toBe(200);
      expect(edited.body.data.memo).toMatchObject({
        body: '고친 내용',
        edited: true,
        expiresAt: created.expiresAt,
      });
      expect(h.moderation.calls.map((call) => call.subject)).toEqual(['memo', 'memo_edit']);
    }));

  it('10분이 지나면 수정할 수 없다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const { id } = (await user.createMemo('처음')).body.data.memo;
      h.clock.advance(10 * MINUTE + 1);
      const res = await user.patch(`/memos/${id}`, { body: '늦음' });
      expect(res.body.error.code).toBe('EDIT_WINDOW_CLOSED');
    }));

  it('수정본이 보류되면 원본을 유지하고 작성자·운영자에게 알린다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const { id } = (await user.createMemo('원본')).body.data.memo;

      h.moderation.set({ verdict: 'hold' });
      const res = await user.patch(`/memos/${id}`, { body: '보류될 수정본' });
      expect(res.status).toBe(202);

      const [memo] = await db.select().from(memos).where(eq(memos.id, id));
      expect(memo?.body).toBe('원본');
      expect((await db.select().from(reviewQueue))[0]).toMatchObject({
        kind: 'memo_edit',
        memoId: id,
        body: '보류될 수정본',
      });
      const rows = await db.select().from(notifications);
      expect(rows.map((row) => `${row.audience}:${row.type}`).sort()).toEqual([
        'operator:memo_edit_held',
        'user:memo_edit_held',
      ]);
    }));

  it('스크랩 허용만 바꾸면 다시 검토하지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const { id } = (await user.createMemo('원본')).body.data.memo;
      const res = await user.patch(`/memos/${id}`, { scrapAllowed: false });
      expect(res.body.data.memo).toMatchObject({ scrapAllowed: false, edited: false });
      expect(h.moderation.calls).toHaveLength(1);
    }));

  it('다른 사람의 메모는 수정·삭제할 수 없다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const { id } = (await author.createMemo('내 메모')).body.data.memo;
      const other = await h.login();

      expect((await other.patch(`/memos/${id}`, { body: '가로채기' })).status).toBe(403);
      expect((await other.delete(`/memos/${id}`)).status).toBe(403);
      expect((await db.select().from(memos).where(eq(memos.id, id)))[0]?.body).toBe('내 메모');
    }));

  it('작성자는 삭제할 수 있고, 삭제 후에는 찾을 수 없다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const { id } = (await user.createMemo('지울 메모')).body.data.memo;
      expect((await user.delete(`/memos/${id}`)).status).toBe(204);
      expect((await user.post(`/memos/${id}/view`, { location: HERE })).status).toBe(404);
      expect((await user.delete('/memos/not-a-uuid')).status).toBe(404);
    }));
});

describe('탈퇴한 작성자', () => {
  it('탈퇴한 사람의 메모는 만료까지 남고 닉네임은 "탈퇴한 사용자"로 표시한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const { id } = (await author.createMemo('남는 메모')).body.data.memo;
      await author.delete('/me');

      const reader = await h.login();
      const view = await reader.post(`/memos/${id}/view`, { location: HERE });
      expect(view.body.data).toMatchObject({ body: '남는 메모', nickname: '탈퇴한 사용자' });
    }));
});
