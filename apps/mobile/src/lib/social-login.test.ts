import { describe, expect, it } from 'vitest';

import { ApiRequestError } from './api-client';
import { isLoginCancelled, loginErrorKind, loginFailureMessage } from './social-login';

describe('로그인 오류 종류', () => {
  it('코드가 있으면 코드를, 없으면 이름을 쓰고 메시지는 담지 않는다', () => {
    expect(loginErrorKind({ code: 'ClientFailed', message: 'token=abc' })).toBe('ClientFailed');
    expect(loginErrorKind({ code: -401 })).toBe('-401');
    expect(loginErrorKind(new TypeError('secret'))).toBe('TypeError');
    expect(loginErrorKind('문자열')).toBe('unknown');
  });
});

describe('소셜 로그인 취소 판단', () => {
  it('코드나 메시지에 cancel이 들어 있으면 취소로 본다', () => {
    expect(isLoginCancelled({ code: 'ClientFailed', message: 'User cancelled login' })).toBe(true);
    expect(isLoginCancelled({ code: 'E_CANCELLED' })).toBe(true);
    expect(isLoginCancelled({ code: 'Naver-Cancelled' })).toBe(true);
    expect(isLoginCancelled({ message: 'CANCELED by user' })).toBe(true);
  });

  it('그 밖의 오류와 값은 취소가 아니다', () => {
    expect(isLoginCancelled({ code: 'Package-Unknown', message: '네트워크 오류' })).toBe(false);
    expect(isLoginCancelled(new Error('실패'))).toBe(false);
    expect(isLoginCancelled({ code: 'Naver-Failed' })).toBe(false);
    expect(isLoginCancelled(null)).toBe(false);
    expect(isLoginCancelled('cancel')).toBe(false);
  });
});

describe('소셜 로그인 실패 문구', () => {
  it('서버에 닿지 못하면 연결 안내를 보여 준다', () => {
    expect(loginFailureMessage(new ApiRequestError(0, 'NETWORK', 'x'))).toBe(
      '서버에 연결할 수 없어요.',
    );
  });

  it('서버에 제공자 설정이 없으면(503) 설정 안내를 보여 준다', () => {
    expect(loginFailureMessage(new ApiRequestError(503, 'OAUTH_FAILED', 'x'))).toBe(
      '이 로그인은 아직 서버에 설정되지 않았어요.',
    );
  });

  it('토큰 검증에 실패하면(401) 다시 시도하라고 한다', () => {
    expect(loginFailureMessage(new ApiRequestError(401, 'OAUTH_FAILED', 'x'))).toBe(
      '로그인을 확인하지 못했어요. 다시 시도해 주세요.',
    );
  });

  it('알 수 없는 오류는 일반 문구이며 원문을 담지 않는다', () => {
    const message = loginFailureMessage(new Error('secret-token-123'));
    expect(message).toBe('로그인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    expect(message).not.toContain('secret');
  });
});
