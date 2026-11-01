import { createApp } from './app';
import { createDb } from './db';
import { parseEnv } from './env';
import { createLogger } from './logger';

const env = parseEnv(process.env);
const logger = createLogger(env.LOG_LEVEL);
const database = createDb(env.DATABASE_URL);
const app = createApp({ logger, getPostgisVersion: database.getPostgisVersion });

// Android 에뮬레이터와 실기기에서도 접속할 수 있도록 모든 인터페이스에서 수신합니다.
const server = app.listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT }, 'api listening');
});

function shutdown() {
  server.close(() => {
    void database.close().finally(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
