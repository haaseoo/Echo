import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const DATABASE_URL = 'postgres://echo:echo_dev@127.0.0.1:5432/echo';

describe('parseEnv', () => {
  it('외부 서비스 키가 없어도 통과하고 기본값을 채운다', () => {
    const env = parseEnv({ DATABASE_URL, GEMINI_API_KEY: '' });
    expect(env.PORT).toBe(4000);
    expect(env.GEMINI_API_KEY).toBeUndefined();
  });

  it('DATABASE_URL이 없으면 실패한다', () => {
    expect(() => parseEnv({})).toThrow('환경변수 오류');
  });
});
