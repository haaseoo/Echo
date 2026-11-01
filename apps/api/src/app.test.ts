import { healthResponseSchema } from '@echo/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { createLogger } from './logger';

const silentLogger = createLogger('silent');

describe('GET /health', () => {
  it('DB가 정상이면 200과 PostGIS 버전을 반환한다', async () => {
    const app = createApp({ logger: silentLogger, getPostgisVersion: async () => '3.6.0' });
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body)).toEqual({
      status: 'ok',
      db: 'ok',
      postgis: '3.6.0',
    });
  });

  it('DB 오류면 503과 degraded를 반환하고 오류 내용은 노출하지 않는다', async () => {
    const app = createApp({
      logger: silentLogger,
      getPostgisVersion: async () => {
        throw new Error('password authentication failed');
      },
    });
    const res = await request(app).get('/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degraded', db: 'error', postgis: null });
  });
});
