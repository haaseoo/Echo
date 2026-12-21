import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const DATABASE_URL = 'postgres://echo:echo_dev@127.0.0.1:5432/echo';
const JWT_SECRET = 'x'.repeat(32);

describe('parseEnv', () => {
  it('외부 서비스 키가 없어도 통과하고 기본값을 채운다', () => {
    const env = parseEnv({ DATABASE_URL, JWT_SECRET, GEMINI_API_KEY: '' });
    expect(env.PORT).toBe(4000);
    expect(env.GEMINI_API_KEY).toBeUndefined();
  });

  it('DATABASE_URL이 없으면 실패한다', () => {
    expect(() => parseEnv({ JWT_SECRET })).toThrow('환경변수 오류');
  });

  it('JWT_SECRET이 없거나 32자보다 짧으면 실패한다', () => {
    expect(() => parseEnv({ DATABASE_URL })).toThrow('JWT_SECRET');
    expect(() => parseEnv({ DATABASE_URL, JWT_SECRET: 'short' })).toThrow('32자');
  });

  it('개발용 로그인은 기본으로 꺼져 있고, 운영 환경에서는 켤 수 없다', () => {
    expect(parseEnv({ DATABASE_URL, JWT_SECRET }).DEV_LOGIN_ENABLED).toBe(false);
    expect(
      parseEnv({ DATABASE_URL, JWT_SECRET, DEV_LOGIN_ENABLED: 'true' }).DEV_LOGIN_ENABLED,
    ).toBe(true);
    expect(() =>
      parseEnv({ DATABASE_URL, JWT_SECRET, DEV_LOGIN_ENABLED: 'true', NODE_ENV: 'production' }),
    ).toThrow('운영 환경');
    expect(() => parseEnv({ DATABASE_URL, JWT_SECRET, DEV_LOGIN_ENABLED: 'yes' })).toThrow();
  });

  it('개발용 자동 공개도 기본으로 꺼져 있고, 운영 환경에서는 켤 수 없다', () => {
    expect(parseEnv({ DATABASE_URL, JWT_SECRET }).DEV_AUTO_PUBLISH).toBe(false);
    expect(() =>
      parseEnv({ DATABASE_URL, JWT_SECRET, DEV_AUTO_PUBLISH: 'true', NODE_ENV: 'production' }),
    ).toThrow('AI 검토');
  });
});
