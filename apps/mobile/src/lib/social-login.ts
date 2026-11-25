import { ApiRequestError } from './api-client';

/**
 * 사용자가 카카오 로그인 창을 닫거나 취소했는지.
 * SDK가 취소를 알리는 방식(오류 코드와 메시지)이 플랫폼마다 달라 "cancel"이 들어 있는지로 판단합니다.
 */
export function isLoginCancelled(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return [code, message].some((value) => typeof value === 'string' && /cancel/i.test(value));
}

/**
 * 개발 중 원인을 찾기 위한 오류 종류(코드 또는 이름). 메시지 원문은 토큰 등이 섞일 수 있어 담지 않습니다.
 */
export function loginErrorKind(error: unknown): string {
  if (typeof error !== 'object' || error === null) return 'unknown';
  const { code, name } = error as { code?: unknown; name?: unknown };
  if (typeof code === 'string' || typeof code === 'number') return String(code).slice(0, 60);
  if (typeof name === 'string') return name.slice(0, 60);
  return 'unknown';
}

/** 로그인 실패를 사용자에게 보여 줄 문구로 바꿉니다. 제공자 토큰이나 오류 원문은 담지 않습니다. */
export function loginFailureMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.code === 'NETWORK') return '서버에 연결할 수 없어요.';
    if (error.status === 503) return '이 로그인은 아직 서버에 설정되지 않았어요.';
    if (error.code === 'OAUTH_FAILED') return '로그인을 확인하지 못했어요. 다시 시도해 주세요.';
  }
  return '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.';
}
