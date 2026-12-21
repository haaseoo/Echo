import { z } from 'zod';

const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const flag = z
  .enum(['true', 'false', ''])
  .optional()
  .transform((value) => value === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    LOG_LEVEL: z.string().default('info'),
    DATABASE_URL: z.url(),
    /** Echo 토큰 서명 키. 32자 이상 무작위 값 */
    JWT_SECRET: z.string().min(32, 'JWT_SECRET은 32자 이상이어야 합니다.'),
    /** 비어 있으면 AI 판정을 할 수 없으므로 모든 메모가 보류됩니다 (자동 공개하지 않음). */
    GEMINI_API_KEY: optional,
    // Flash-Lite: 팀 결정(2026-11-27). 50문장 비교에서 판정이 충분하고 응답이 약 0.8초(Flash 약 5초)입니다.
    GEMINI_MODEL: z.string().default('gemini-flash-lite-latest'),
    GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
    /** 카카오 앱 ID. 앱이 보낸 카카오 토큰이 Echo 앱에서 발급된 것인지 확인합니다. 비어 있으면 카카오 로그인을 거절합니다. */
    KAKAO_APP_ID: optional,
    /**
     * 개발용 로그인(POST /api/v1/auth/dev). 소셜 로그인 키 없이 앱을 확인할 때만 켭니다.
     * 누구나 계정을 만들 수 있으므로 NODE_ENV=production에서는 켤 수 없습니다.
     */
    DEV_LOGIN_ENABLED: flag,
    /**
     * 개발 환경에서 GEMINI_API_KEY가 없을 때 규칙 필터만 통과하면 바로 공개합니다(AI 단계 생략).
     * 키가 있으면 무시합니다. 사전 검토 원칙을 건너뛰므로 NODE_ENV=production에서는 켤 수 없습니다.
     */
    DEV_AUTO_PUBLISH: flag,
  })
  .refine((env) => !(env.DEV_LOGIN_ENABLED && env.NODE_ENV === 'production'), {
    path: ['DEV_LOGIN_ENABLED'],
    message: '운영 환경(NODE_ENV=production)에서는 개발용 로그인을 켤 수 없습니다.',
  })
  .refine((env) => !(env.DEV_AUTO_PUBLISH && env.NODE_ENV === 'production'), {
    path: ['DEV_AUTO_PUBLISH'],
    message: '운영 환경(NODE_ENV=production)에서는 AI 검토를 건너뛸 수 없습니다.',
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`환경변수 오류:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
