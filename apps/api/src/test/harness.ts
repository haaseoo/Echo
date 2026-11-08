import { cellCenter, cellOf, unproject, type LocationInput } from '@echo/shared';
import { randomUUID } from 'node:crypto';
import type { DestinationStream } from 'pino';
import request from 'supertest';

import { createApp } from '../app';
import type { ProviderVerifiers } from '../auth/providers';
import { createAuthService } from '../auth/service';
import { createTokenSigner } from '../auth/tokens';
import { createDb, type Database } from '../db';
import { createLogger } from '../logger';
import { createMemoService } from '../memos/service';
import { createThreadService } from '../memos/threads';
import { testDatabaseUrl } from './database-url';
import type { ModerationOutcome } from '../moderation/pipeline';

/**
 * DB 통합 테스트 도구. 테스트마다 트랜잭션을 열고 끝나면 롤백하므로 로컬 DB 데이터가 남지 않습니다.
 * 테스트 전용 DB(echo_test)를 쓰며, global-setup이 만들고 마이그레이션을 적용합니다.
 */
const database = createDb(testDatabaseUrl());

export const closeDb = () => database.close();

class Rollback extends Error {}

export async function withRollback(fn: (db: Database) => Promise<void>) {
  try {
    await database.db.transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    });
  } catch (err) {
    if (!(err instanceof Rollback)) throw err;
  }
}

// ---- 위치 ----

/** 서울시청 근처 격자. 같은 격자 안의 지점과 인접 격자 지점을 만들어 씁니다. */
const base = cellOf({ latitude: 37.5665, longitude: 126.978 });

export function pointIn(columnOffset: number, rowOffset: number, dx = 50, dy = 50): LocationInput {
  const { latitude, longitude } = unproject({
    x: (base.column + columnOffset) * 100 + dx,
    y: (base.row + rowOffset) * 100 + dy,
  });
  return { latitude, longitude, accuracy: 10 };
}

export const HERE = pointIn(0, 0);
export const HERE_EDGE = pointIn(0, 0, 1, 99);
export const NEXT_CELL = pointIn(1, 0, 1, 50);
export const FAR_AWAY = pointIn(30, 30);
export const BASE_GRID_ID = base.gridId;
export const BASE_CENTER = cellCenter(base);

// ---- 앱 ----

export type Harness = Awaited<ReturnType<typeof createHarness>>;

export function createHarness(
  db: Database,
  options: { logStream?: DestinationStream; devLoginEnabled?: boolean } = {},
) {
  let current = new Date('2026-11-07T03:00:00.000Z');
  const clock = {
    now: () => new Date(current),
    advance(ms: number) {
      current = new Date(current.getTime() + ms);
    },
  };

  /** 다음 검토 결과를 지정합니다. 기본은 게시. */
  let nextOutcome: ModerationOutcome = {
    verdict: 'publish',
    categories: [],
    stage: 'ai',
    model: 'test',
  };
  let failNext = false;
  const moderation = {
    calls: [] as { subject: string; text: string; context?: string }[],
    /** 다음 검토 호출에서 예외를 던집니다 (처리 중 오류 상황). */
    failOnce() {
      failNext = true;
    },
    set(outcome: Partial<ModerationOutcome>) {
      nextOutcome = { verdict: 'publish', categories: [], stage: 'ai', model: 'test', ...outcome };
    },
  };

  // 토큰 문자열을 그대로 제공자 고유 ID로 사용하는 가짜 검증기입니다.
  const verifiers: ProviderVerifiers = {
    kakao: async (token) => token,
    naver: async (token) => token,
  };

  const signer = createTokenSigner('test-secret-test-secret-test-secret');
  const auth = createAuthService({ db, signer, now: clock.now });
  const moderate = async (input: { subject: string; text: string; context?: string }) => {
    moderation.calls.push(input);
    if (failNext) {
      failNext = false;
      throw new Error('moderation failed');
    }
    return nextOutcome;
  };
  const memos = createMemoService({ db, now: clock.now, moderate });
  const threads = createThreadService({ db, now: clock.now, moderate });
  const app = createApp({
    logger: createLogger(options.logStream ? 'info' : 'silent', options.logStream),
    getPostgisVersion: async () => '3.6.0',
    api: {
      db,
      now: clock.now,
      signer,
      verifiers,
      auth,
      memos,
      threads,
      devLoginEnabled: options.devLoginEnabled,
    },
  });

  const http = request(app);

  async function login(providerUserId = `user-${randomUUID()}`, provider = 'kakao') {
    const res = await http.post(`/api/v1/auth/${provider}`).send({ accessToken: providerUserId });
    if (res.status !== 200) throw new Error(`login failed ${res.status}`);
    const token = res.body.data.accessToken as string;
    return {
      providerUserId,
      tokens: res.body.data,
      get: (path: string) => http.get(`/api/v1${path}`).set('authorization', `Bearer ${token}`),
      post: (path: string, body: object, headers: Record<string, string> = {}) =>
        http.post(`/api/v1${path}`).set('authorization', `Bearer ${token}`).set(headers).send(body),
      patch: (path: string, body: object) =>
        http.patch(`/api/v1${path}`).set('authorization', `Bearer ${token}`).send(body),
      delete: (path: string) =>
        http.delete(`/api/v1${path}`).set('authorization', `Bearer ${token}`),
      createMemo: (
        body: string,
        location: LocationInput = HERE,
        key: string = randomUUID(),
        extra: object = {},
      ) =>
        http
          .post('/api/v1/memos')
          .set('authorization', `Bearer ${token}`)
          .set('idempotency-key', key)
          .send({ body, location, ...extra }),
      reply: (
        memoId: string,
        body: string,
        extra: { location?: LocationInput; parentReplyId?: string } = { location: HERE },
        key: string = randomUUID(),
      ) =>
        http
          .post(`/api/v1/memos/${memoId}/replies`)
          .set('authorization', `Bearer ${token}`)
          .set('idempotency-key', key)
          .send({ body, ...extra }),
      put: (path: string, body: object) =>
        http.put(`/api/v1${path}`).set('authorization', `Bearer ${token}`).send(body),
    };
  }

  return { http, clock, moderation, login, db };
}

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
