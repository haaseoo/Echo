import { sql } from 'drizzle-orm';
import { drizzle, type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';

/** 연결 풀과 트랜잭션을 모두 받을 수 있는 DB 타입입니다. 테스트는 롤백할 트랜잭션을 넘깁니다. */
export type Database = PgDatabase<NodePgQueryResultHKT>;

export function createDb(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 3000 });
  // 유휴 연결 오류로 프로세스가 종료되지 않게 합니다. 다음 쿼리에서 다시 연결합니다.
  pool.on('error', () => {});
  const db = drizzle(pool);

  return {
    db: db as Database,
    /** 연결을 확인하고 PostGIS 버전을 반환합니다. 확장이 없으면 예외가 발생합니다. */
    async getPostgisVersion(): Promise<string> {
      const result = await db.execute<{ version: string }>(
        sql`select PostGIS_Lib_Version() as version`,
      );
      const version = result.rows[0]?.version;
      if (!version) throw new Error('PostGIS 버전을 확인할 수 없습니다.');
      return version;
    },
    close: () => pool.end(),
  };
}
