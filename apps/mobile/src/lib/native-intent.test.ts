import { describe, expect, it } from 'vitest';

import { redirectSystemPath } from './native-intent';

describe('앱 밖에서 들어온 주소 처리', () => {
  it('네이버 로그인 복귀 주소는 실행 중에는 무시한다', () => {
    expect(
      redirectSystemPath({
        path: 'echonaverlogin://authorize?error=access_denied',
        initial: false,
      }),
    ).toBeNull();
    expect(redirectSystemPath({ path: 'EchoNaverLogin://x', initial: false })).toBeNull();
  });

  it('네이버 복귀 주소로 앱이 처음 켜지면 첫 화면으로 보낸다', () => {
    expect(redirectSystemPath({ path: 'echonaverlogin://authorize', initial: true })).toBe('/');
  });

  it('그 밖의 주소는 그대로 둔다', () => {
    expect(redirectSystemPath({ path: '/memo?id=1', initial: false })).toBe('/memo?id=1');
    expect(redirectSystemPath({ path: 'echo://cell', initial: true })).toBe('echo://cell');
  });
});
