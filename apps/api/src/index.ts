import { createApp } from './app';
import { createKakaoVerifier, createNaverVerifier } from './auth/providers';
import { createAuthService } from './auth/service';
import { createTokenSigner } from './auth/tokens';
import { createDb } from './db';
import { parseEnv } from './env';
import { runCleanup } from './jobs/cleanup';
import { createLogger } from './logger';
import { createMemoService } from './memos/service';
import { createThreadService } from './memos/threads';
import { createGeminiModerator } from './moderation/gemini';
import { createModerationPipeline } from './moderation/pipeline';

const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;

const env = parseEnv(process.env);
const logger = createLogger(env.LOG_LEVEL);
const database = createDb(env.DATABASE_URL);
const now = () => new Date();

if (!env.GEMINI_API_KEY) {
  logger.warn(
    env.DEV_AUTO_PUBLISH
      ? 'GEMINI_API_KEY 없음: 개발용 자동 공개로 규칙 필터만 통과하면 공개합니다.'
      : 'GEMINI_API_KEY 없음: 모든 메모가 보류됩니다.',
  );
}
if (!env.KAKAO_APP_ID) logger.warn('KAKAO_APP_ID 없음: 카카오 로그인을 거절합니다.');
if (env.DEV_LOGIN_ENABLED) logger.warn('개발용 로그인이 켜져 있습니다. 운영 서버에서는 끄세요.');

const signer = createTokenSigner(env.JWT_SECRET);
const moderate = createModerationPipeline(
  env.GEMINI_API_KEY
    ? createGeminiModerator({
        apiKey: env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL,
        timeoutMs: env.GEMINI_TIMEOUT_MS,
      })
    : null,
  { devAutoPublish: env.DEV_AUTO_PUBLISH },
);

const app = createApp({
  logger,
  getPostgisVersion: database.getPostgisVersion,
  api: {
    db: database.db,
    now,
    signer,
    verifiers: {
      kakao: createKakaoVerifier({ appId: env.KAKAO_APP_ID }),
      naver: createNaverVerifier(),
    },
    auth: createAuthService({ db: database.db, signer, now }),
    memos: createMemoService({ db: database.db, now, moderate }),
    threads: createThreadService({ db: database.db, now, moderate }),
    devLoginEnabled: env.DEV_LOGIN_ENABLED,
  },
});

// Android 에뮬레이터와 실기기에서도 접속할 수 있도록 모든 인터페이스에서 수신합니다.
const server = app.listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT }, 'api listening');
});

async function cleanup() {
  try {
    logger.info(await runCleanup(database.db, now()), 'cleanup finished');
  } catch (err) {
    logger.error({ err }, 'cleanup failed');
  }
}
void cleanup();
const cleanupTimer = setInterval(() => void cleanup(), CLEANUP_INTERVAL_MS);
cleanupTimer.unref();

function shutdown() {
  clearInterval(cleanupTimer);
  server.close(() => {
    void database.close().finally(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
