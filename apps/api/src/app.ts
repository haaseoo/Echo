import { API_PREFIX, type HealthResponse } from '@echo/shared';
import express from 'express';
import type { Logger } from 'pino';

import { createErrorHandler } from './http/errors';
import { createApiRouter, type ApiDeps } from './routes';

type AppDeps = {
  logger: Logger;
  getPostgisVersion: () => Promise<string>;
  /** 없으면 /health만 제공합니다 (헬스 체크 테스트용). */
  api?: ApiDeps;
};

export function createApp({ logger, getPostgisVersion, api }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');

  // 본문 파싱 오류로 끝난 요청도 기록되도록 파서보다 먼저 등록합니다.
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on('finish', () => {
      // 쿼리스트링에 좌표가 포함될 수 있으므로 originalUrl 대신 path만 기록합니다.
      logger.info({
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });
    next();
  });

  app.use(express.json({ limit: '16kb' }));

  app.get('/health', async (_req, res) => {
    let response: HealthResponse;
    try {
      const postgis = await getPostgisVersion();
      response = { status: 'ok', db: 'ok', postgis };
    } catch (err) {
      logger.error({ err }, 'health check failed');
      response = { status: 'degraded', db: 'error', postgis: null };
    }
    res.status(response.status === 'ok' ? 200 : 503).json(response);
  });

  if (api) app.use(API_PREFIX, createApiRouter(api));

  app.use(createErrorHandler(logger));
  return app;
}
