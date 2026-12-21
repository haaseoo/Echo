import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { DEFAULT_ADMIN_URL, testDatabaseUrl } from './database-url';

/**
 * 테스트 시작 전에 한 번 실행합니다. 테스트 DB가 없으면 만들고 최신 마이그레이션을 적용합니다.
 * 로컬 DB 컨테이너(pnpm db:up)나 CI의 PostgreSQL 서비스가 실행 중이어야 합니다.
 */
export default async function setup() {
  const target = new URL(testDatabaseUrl());
  const name = target.pathname.slice(1);
  if (!/^[a-z_][a-z0-9_]*$/.test(name))
    throw new Error(`테스트 DB 이름이 올바르지 않습니다: ${name}`);

  const admin = new Pool({ connectionString: process.env.DATABASE_URL ?? DEFAULT_ADMIN_URL });
  try {
    const exists = await admin.query('select 1 from pg_database where datname = $1', [name]);
    if (exists.rowCount === 0) await admin.query(`create database "${name}"`);
  } finally {
    await admin.end();
  }

  const pool = new Pool({ connectionString: target.toString() });
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)),
    });
  } finally {
    await pool.end();
  }
}
