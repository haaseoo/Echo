import type { HealthResponse } from '@echo/shared';
import express from 'express';
import type { Logger } from 'pino';

type AppDeps = {
  logger: Logger;
  getPostgisVersion: () => Promise<string>;
};

export function createApp({ logger, getPostgisVersion }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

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

  return app;
}
