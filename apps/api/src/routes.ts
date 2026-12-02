import {
  archiveListQuerySchema,
  createMemoRequestSchema,
  createReplyRequestSchema,
  devLoginRequestSchema,
  locationRequestSchema,
  memoListRequestSchema,
  refreshRequestSchema,
  replyListRequestSchema,
  setReactionRequestSchema,
  socialLoginRequestSchema,
  socialProviderSchema,
  threadRequestSchema,
  updateMemoRequestSchema,
  type Me,
} from '@echo/shared';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { createArchiveService } from './archive/service';
import { currentUserId, requireAuth } from './auth/middleware';
import type { ProviderVerifiers } from './auth/providers';
import type { AuthService } from './auth/service';
import type { TokenSigner } from './auth/tokens';
import type { Database } from './db';
import { socialAccounts, users } from './db/schema';
import { ApiError, parseBody } from './http/errors';
import type { MemoService } from './memos/service';
import type { ThreadService } from './memos/threads';

export type ApiDeps = {
  db: Database;
  now: () => Date;
  signer: TokenSigner;
  verifiers: ProviderVerifiers;
  auth: AuthService;
  memos: MemoService;
  threads: ThreadService;
  /** 개발용 로그인 사용 여부. env에서 운영 환경일 때 켜지지 않도록 검사합니다. */
  devLoginEnabled?: boolean;
};

const uuidSchema = z.uuid();

function idempotencyKey(value: unknown): string {
  const key = uuidSchema.safeParse(value);
  if (!key.success) {
    throw new ApiError(400, 'VALIDATION_FAILED', 'Idempotency-Key 헤더(UUID)가 필요합니다.');
  }
  return key.data;
}

function memoIdParam(value: unknown): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) throw new ApiError(404, 'MEMO_NOT_FOUND', '메모를 찾을 수 없어요.');
  return parsed.data;
}

/**
 * /api/v1 라우터. 위치가 필요한 요청은 모두 POST 본문으로 받습니다.
 * 요청 로그에는 경로만 남으므로 경로에 좌표나 격자 ID를 넣지 않습니다.
 */
export function createApiRouter(deps: ApiDeps): Router {
  const router = Router();
  const archive = createArchiveService({ db: deps.db, now: deps.now });

  // ---- 인증 (토큰 불필요) ----

  router.post('/auth/refresh', async (req, res) => {
    const { refreshToken } = parseBody(refreshRequestSchema, req.body);
    res.json({ data: await deps.auth.refresh(refreshToken) });
  });

  router.post('/auth/logout', async (req, res) => {
    const { refreshToken } = parseBody(refreshRequestSchema, req.body);
    await deps.auth.logout(refreshToken);
    res.status(204).end();
  });

  // 개발용 로그인: 꺼져 있으면 라우트 자체를 만들지 않아 404가 됩니다.
  if (deps.devLoginEnabled) {
    router.post('/auth/dev', async (req, res) => {
      const { name } = parseBody(devLoginRequestSchema, req.body);
      res.json({ data: await deps.auth.login('dev', name) });
    });
  }

  // /auth/refresh, /auth/logout, /auth/dev보다 뒤에 두어야 provider로 잘못 매칭되지 않습니다.
  router.post('/auth/:provider', async (req, res) => {
    const provider = socialProviderSchema.safeParse(req.params.provider);
    if (!provider.success) throw new ApiError(404, 'NOT_FOUND', '지원하지 않는 로그인 방식입니다.');
    const { accessToken } = parseBody(socialLoginRequestSchema, req.body);
    const providerUserId = await deps.verifiers[provider.data](accessToken);
    res.json({ data: await deps.auth.login(provider.data, providerUserId) });
  });

  // ---- 이후는 로그인 필요 ----

  router.use(requireAuth(deps));

  router.get('/me', async (_req, res) => {
    const userId = currentUserId(res);
    const [user] = await deps.db
      .select({ createdAt: users.createdAt, notifyReplies: users.notifyReplies })
      .from(users)
      .where(eq(users.id, userId));
    const accounts = await deps.db
      .select({ provider: socialAccounts.provider })
      .from(socialAccounts)
      .where(eq(socialAccounts.userId, userId));
    const me: Me = {
      providers: accounts.map((account) => account.provider),
      createdAt: user!.createdAt.toISOString(),
      notifyReplies: user!.notifyReplies,
    };
    res.json({ data: me });
  });

  router.delete('/me', async (_req, res) => {
    await deps.auth.withdraw(currentUserId(res));
    res.status(204).end();
  });

  router.post('/memos', async (req, res) => {
    const key = idempotencyKey(req.get('idempotency-key'));
    const input = parseBody(createMemoRequestSchema, req.body);
    const result = await deps.memos.create(currentUserId(res), key, input);
    res.status(result.status).json(result.body);
  });

  router.post('/memos/nearby', async (req, res) => {
    const { location } = parseBody(locationRequestSchema, req.body);
    res.json({ data: await deps.memos.nearby(location) });
  });

  router.post('/memos/in-cell', async (req, res) => {
    const input = parseBody(memoListRequestSchema, req.body);
    res.json({ data: await deps.memos.listInCell(currentUserId(res), input) });
  });

  router.post('/memos/:memoId/view', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    const { location } = parseBody(locationRequestSchema, req.body);
    res.json({ data: await deps.memos.view(currentUserId(res), memoId, location) });
  });

  // ---- 답장·반응. 위치는 본문으로만 받고, 답장이 공개된 참여자는 위치 없이 접근합니다. ----

  router.post('/memos/:memoId/thread', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    const { location } = parseBody(threadRequestSchema, req.body);
    res.json({ data: await deps.threads.thread(currentUserId(res), memoId, location) });
  });

  router.post('/memos/:memoId/replies/list', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    const input = parseBody(replyListRequestSchema, req.body);
    res.json({ data: await deps.threads.listReplies(currentUserId(res), memoId, input) });
  });

  router.post('/memos/:memoId/replies', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    const key = idempotencyKey(req.get('idempotency-key'));
    const input = parseBody(createReplyRequestSchema, req.body);
    const result = await deps.threads.createReply(currentUserId(res), memoId, key, input);
    res.status(result.status).json(result.body);
  });

  router.delete('/memos/:memoId/replies/:replyId', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    const replyId = uuidSchema.safeParse(req.params.replyId);
    if (!replyId.success) throw new ApiError(404, 'REPLY_NOT_FOUND', '답장을 찾을 수 없어요.');
    await deps.threads.deleteReply(currentUserId(res), memoId, replyId.data);
    res.status(204).end();
  });

  router.put('/memos/:memoId/reaction', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    const input = parseBody(setReactionRequestSchema, req.body);
    res.json({ data: await deps.threads.setReaction(currentUserId(res), memoId, input) });
  });

  router.put('/memos/:memoId/scrap', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    const { location } = parseBody(threadRequestSchema, req.body);
    res.json({ data: await deps.threads.scrap(currentUserId(res), memoId, location) });
  });

  router.delete('/memos/:memoId/scrap', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    res.json({ data: await deps.threads.unscrap(currentUserId(res), memoId) });
  });

  // ---- 개인 보관함 (아카이브) ----

  // 쿼리스트링에는 종류·커서·개수만 받습니다. 위치 정보는 받지 않습니다.
  router.get('/me/archive', async (req, res) => {
    const query = parseBody(archiveListQuerySchema, req.query);
    res.json({ data: await archive.list(currentUserId(res), query) });
  });

  router.patch('/memos/:memoId', async (req, res) => {
    const memoId = memoIdParam(req.params.memoId);
    const input = parseBody(updateMemoRequestSchema, req.body);
    const result = await deps.memos.update(currentUserId(res), memoId, input);
    res.status(result.status).json(result.body);
  });

  router.delete('/memos/:memoId', async (req, res) => {
    await deps.memos.remove(currentUserId(res), memoIdParam(req.params.memoId));
    res.status(204).end();
  });

  return router;
}
