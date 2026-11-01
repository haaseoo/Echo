import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

const rootEnv = '../../.env';
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL이 없습니다. cp .env.example .env 를 먼저 실행하세요.');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url },
  // spatial_ref_sys 등 PostGIS 내부 테이블을 마이그레이션 대상에서 제외합니다.
  extensionsFilters: ['postgis'],
});
