import { eq } from 'drizzle-orm';
import type { RequestHandler, Response } from 'express';

import type { Database } from '../db';
import { users } from '../db/schema';
import { ApiError } from '../http/errors';
import type { TokenSigner } from './tokens';

/**
 * Authorization: Bearer <token>을 확인합니다. 토큰이 유효해도 탈퇴한 사용자면 거절합니다.
 * 탈퇴 즉시 인증을 무효화하기 위해 요청마다 사용자 상태를 확인합니다.
 */
export function requireAuth(deps: {
  db: Database;
  signer: TokenSigner;
  now: () => Date;
}): RequestHandler {
  return async (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer (\S+)$/i.exec(header);
    if (!match) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.');

    const userId = await deps.signer.verify(match[1]!, deps.now());
    const [user] = await deps.db
      .select({ withdrawnAt: users.withdrawnAt })
      .from(users)
      .where(eq(users.id, userId));
    if (!user || user.withdrawnAt) {
      throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.');
    }
    res.locals.userId = userId;
    next();
  };
}

export function currentUserId(res: Response): string {
  const userId: unknown = res.locals.userId;
  if (typeof userId !== 'string')
    throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.');
  return userId;
}
