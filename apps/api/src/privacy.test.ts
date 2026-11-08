import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';

import { closeDb, createHarness, HERE, withRollback } from './test/harness';

afterAll(closeDb);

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

/** 좌표를 문자열로 찾을 때 쓰는 조각들. 소수 4자리(약 10m)만 일치해도 원본 좌표로 봅니다. */
function coordinateFragments() {
  return [HERE.latitude, HERE.longitude].map((value) => value.toFixed(4));
}

describe('원본 GPS 보호 (완료 기준 6)', () => {
  it('앱 테이블에 좌표·공간 컬럼이 없다', () =>
    withRollback(async (db) => {
      const result = await db.execute<{
        table_name: string;
        column_name: string;
        udt_name: string;
      }>(
        sql`select table_name, column_name, udt_name from information_schema.columns
            where table_schema = 'public' and table_name in ${APP_TABLES}`,
      );
      expect(result.rows.length).toBeGreaterThan(0);
      for (const { table_name, column_name, udt_name } of result.rows) {
        expect(column_name, `${table_name}.${column_name}`).not.toMatch(
          /lat|lng|lon|coord|geom|geog|point|position/i,
        );
        expect(udt_name, `${table_name}.${column_name}`).not.toMatch(/geometry|geography|point/);
      }
    }));

  it('작성·주변 조회·목록·상세를 거친 뒤 DB와 로그 어디에도 좌표가 없다', () =>
    withRollback(async (db) => {
      const lines: string[] = [];
      const h = createHarness(db, {
        logStream: { write: (line: string) => void lines.push(line) },
      });
      const user = await h.login();

      const created = await user.createMemo('좌표 추적 테스트');
      expect(created.status).toBe(201);
      const { id, gridId } = created.body.data.memo;
      await user.post('/memos/nearby', { location: HERE });
      await user.post('/memos/in-cell', { gridId, location: HERE });
      await user.post(`/memos/${id}/view`, { location: HERE });
      // 검증 실패 응답에도 입력 좌표를 되돌려 주지 않습니다.
      const invalid = await user.post('/memos/nearby', { location: { ...HERE, accuracy: -1 } });
      expect(invalid.status).toBe(400);

      const dump = [];
      for (const table of APP_TABLES) {
        const rows = await db.execute(sql`select * from ${sql.identifier(table)}`);
        dump.push(JSON.stringify(rows.rows));
      }
      const stored = dump.join('\n');
      const logged = lines.join('\n');

      expect(logged).toContain('/api/v1/memos/nearby');
      for (const fragment of coordinateFragments()) {
        expect(stored, 'DB').not.toContain(fragment);
        expect(logged, '로그').not.toContain(fragment);
        expect(JSON.stringify(invalid.body), '오류 응답').not.toContain(fragment);
      }
    }));
});
