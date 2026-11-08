import { createHash, randomBytes } from 'node:crypto';
import { errors, jwtVerify, SignJWT } from 'jose';

import { ApiError } from '../http/errors';

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
export const REFRESH_TOKEN_TTL_DAYS = 30;

const ISSUER = 'echo-api';
const AUDIENCE = 'echo-app';

/**
 * Echo 액세스 토큰(JWT, HS256). 내부 사용자 UUID(sub)와 만료만 담습니다.
 * 실명·이메일·소셜 정보는 넣지 않습니다.
 */
export function createTokenSigner(secret: string) {
  const key = new TextEncoder().encode(secret);

  return {
    async sign(userId: string, now: Date) {
      const issuedAt = Math.floor(now.getTime() / 1000);
      const expiresAt = issuedAt + ACCESS_TOKEN_TTL_SECONDS;
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt(issuedAt)
        .setExpirationTime(expiresAt)
        .sign(key);
      return { token, expiresAt: new Date(expiresAt * 1000) };
    },

    /** 서명·발급자·대상·만료를 확인하고 사용자 ID를 반환합니다. */
    async verify(token: string, now: Date): Promise<string> {
      try {
        const { payload } = await jwtVerify(token, key, {
          algorithms: ['HS256'],
          issuer: ISSUER,
          audience: AUDIENCE,
          currentDate: now,
        });
        if (!payload.sub) throw new Error('sub 없음');
        return payload.sub;
      } catch (err) {
        if (err instanceof errors.JWTExpired) {
          throw new ApiError(401, 'TOKEN_EXPIRED', '로그인이 만료되었습니다.');
        }
        throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.');
      }
    },
  };
}

export type TokenSigner = ReturnType<typeof createTokenSigner>;

/** 리프레시 토큰 원문. 앱에만 전달하고 서버에는 해시만 저장합니다. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
