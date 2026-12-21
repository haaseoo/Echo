import type { SocialProvider } from '@echo/shared';
import { z } from 'zod';

import { ApiError } from '../http/errors';

/**
 * 앱이 카카오·네이버 SDK로 받은 액세스 토큰을 검증하고 제공자별 고유 ID를 반환합니다.
 * 이름·이메일·프로필은 요청하지도 저장하지도 않습니다.
 */
export type ProviderVerifier = (accessToken: string) => Promise<string>;
export type ProviderVerifiers = Record<SocialProvider, ProviderVerifier>;

type Fetch = typeof fetch;

const PROVIDER_TIMEOUT_MS = 5000;

function oauthFailed() {
  return new ApiError(401, 'OAUTH_FAILED', '소셜 로그인 정보를 확인하지 못했습니다.');
}

async function getJson(fetchImpl: Fetch, url: string, accessToken: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch {
    throw oauthFailed();
  }
  if (!response.ok) throw oauthFailed();
  return response.json().catch(() => {
    throw oauthFailed();
  });
}

const kakaoTokenInfoSchema = z.object({ id: z.number(), app_id: z.number() });

/**
 * 카카오: 토큰 정보 API로 사용자 ID와 앱 ID를 함께 받습니다.
 * 앱 ID가 Echo 앱과 다르면 다른 앱에서 발급된 토큰이므로 거절합니다.
 */
export function createKakaoVerifier(options: { appId?: string; fetch?: Fetch }): ProviderVerifier {
  const fetchImpl = options.fetch ?? fetch;
  return async (accessToken) => {
    if (!options.appId) {
      throw new ApiError(503, 'OAUTH_FAILED', '카카오 로그인이 아직 설정되지 않았습니다.');
    }
    const parsed = kakaoTokenInfoSchema.safeParse(
      await getJson(fetchImpl, 'https://kapi.kakao.com/v1/user/access_token_info', accessToken),
    );
    if (!parsed.success || String(parsed.data.app_id) !== options.appId) throw oauthFailed();
    return String(parsed.data.id);
  };
}

const naverProfileSchema = z.object({
  resultcode: z.literal('00'),
  response: z.object({ id: z.string().min(1) }),
});

/**
 * 네이버: 프로필 API에서 고유 ID만 사용합니다.
 * 네이버 고유 ID는 애플리케이션마다 다르게 발급되므로, 다른 앱의 토큰으로는 기존 Echo 계정에 로그인할 수 없습니다.
 * (토큰의 발급 앱을 직접 확인하는 방법은 docs/decisions/mvp-policies.md의 확인 필요 항목에 있습니다.)
 */
export function createNaverVerifier(options: { fetch?: Fetch } = {}): ProviderVerifier {
  const fetchImpl = options.fetch ?? fetch;
  return async (accessToken) => {
    const parsed = naverProfileSchema.safeParse(
      await getJson(fetchImpl, 'https://openapi.naver.com/v1/nid/me', accessToken),
    );
    if (!parsed.success) throw oauthFailed();
    return parsed.data.response.id;
  };
}
