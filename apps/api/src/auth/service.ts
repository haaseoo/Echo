import { ACCOUNT_DELETION_GRACE_DAYS, type AccountProvider, type AuthTokens } from '@echo/shared';
import { and, eq, isNull } from 'drizzle-orm';

import type { Database } from '../db';
import { archiveItems, authSessions, socialAccounts, users } from '../db/schema';
import { ApiError } from '../http/errors';
import {
  generateRefreshToken,
  hashToken,
  REFRESH_TOKEN_TTL_DAYS,
  type TokenSigner,
} from './tokens';

const DAY_MS = 24 * 60 * 60 * 1000;

type Deps = { db: Database; signer: TokenSigner; now: () => Date };

export function createAuthService({ db, signer, now }: Deps) {
  async function issueTokens(
    tx: Database,
    userId: string,
    at: Date,
    restored: boolean,
  ): Promise<AuthTokens> {
    const refreshToken = generateRefreshToken();
    const refreshExpiresAt = new Date(at.getTime() + REFRESH_TOKEN_TTL_DAYS * DAY_MS);
    await tx.insert(authSessions).values({
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: refreshExpiresAt,
      createdAt: at,
    });
    const access = await signer.sign(userId, at);
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt.toISOString(),
      refreshToken,
      refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
      restored,
    };
  }

  return {
    /**
     * 소셜 계정으로 로그인합니다. 처음이면 가입하고, 탈퇴 후 30일 이내면 계정을 복구합니다.
     * 30일이 지났는데 정리 작업이 아직 지우지 않은 계정은 지금 지우고 새로 가입시킵니다.
     */
    async login(provider: AccountProvider, providerUserId: string): Promise<AuthTokens> {
      const at = now();
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select({ userId: users.id, withdrawnAt: users.withdrawnAt })
          .from(socialAccounts)
          .innerJoin(users, eq(users.id, socialAccounts.userId))
          .where(
            and(
              eq(socialAccounts.provider, provider),
              eq(socialAccounts.providerUserId, providerUserId),
            ),
          )
          .for('update');

        if (existing && !existing.withdrawnAt) {
          return issueTokens(tx, existing.userId, at, false);
        }
        if (existing?.withdrawnAt) {
          const graceEnds = existing.withdrawnAt.getTime() + ACCOUNT_DELETION_GRACE_DAYS * DAY_MS;
          if (at.getTime() < graceEnds) {
            await tx.update(users).set({ withdrawnAt: null }).where(eq(users.id, existing.userId));
            return issueTokens(tx, existing.userId, at, true);
          }
          await tx.delete(users).where(eq(users.id, existing.userId));
        }

        const [user] = await tx.insert(users).values({ createdAt: at }).returning({ id: users.id });
        await tx.insert(socialAccounts).values({
          userId: user!.id,
          provider,
          providerUserId,
          createdAt: at,
        });
        return issueTokens(tx, user!.id, at, false);
      });
    },

    /**
     * 리프레시 토큰을 새 토큰으로 교체합니다. 이미 폐기된 토큰이 다시 쓰이면
     * 탈취로 보고 해당 사용자의 모든 세션을 폐기합니다.
     */
    async refresh(refreshToken: string): Promise<AuthTokens> {
      const at = now();
      const invalid = new ApiError(401, 'UNAUTHENTICATED', '다시 로그인해 주세요.');
      // 트랜잭션 안에서 예외를 던지면 세션 폐기도 롤백되므로, 결과를 돌려받은 뒤 거절합니다.
      const result = await db.transaction(async (tx) => {
        const [session] = await tx
          .select({
            id: authSessions.id,
            userId: authSessions.userId,
            expiresAt: authSessions.expiresAt,
            revokedAt: authSessions.revokedAt,
            withdrawnAt: users.withdrawnAt,
          })
          .from(authSessions)
          .innerJoin(users, eq(users.id, authSessions.userId))
          .where(eq(authSessions.tokenHash, hashToken(refreshToken)))
          .for('update');

        if (!session) return null;
        if (session.revokedAt) {
          await tx
            .update(authSessions)
            .set({ revokedAt: at })
            .where(and(eq(authSessions.userId, session.userId), isNull(authSessions.revokedAt)));
          return null;
        }
        if (session.withdrawnAt || session.expiresAt <= at) return null;

        await tx.update(authSessions).set({ revokedAt: at }).where(eq(authSessions.id, session.id));
        return issueTokens(tx, session.userId, at, false);
      });
      if (!result) throw invalid;
      return result;
    },

    async logout(refreshToken: string): Promise<void> {
      await db
        .update(authSessions)
        .set({ revokedAt: now() })
        .where(
          and(eq(authSessions.tokenHash, hashToken(refreshToken)), isNull(authSessions.revokedAt)),
        );
    },

    /**
     * 탈퇴: 즉시 모든 세션을 폐기하고, 이후 액세스 토큰도 인증 미들웨어에서 거절됩니다.
     * 사용자 행은 30일 보관 후 정리 작업이 삭제합니다 (docs/architecture/database-schema.md의 삭제 범위).
     */
    async withdraw(userId: string): Promise<void> {
      const at = now();
      await db.transaction(async (tx) => {
        await tx.update(users).set({ withdrawnAt: at }).where(eq(users.id, userId));
        // 개인 보관함은 탈퇴 즉시 삭제합니다.
        await tx.delete(archiveItems).where(eq(archiveItems.ownerId, userId));
        await tx
          .update(authSessions)
          .set({ revokedAt: at })
          .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
