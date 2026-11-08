/**
 * 로그인 세션 (Echo 액세스·리프레시 토큰).
 *
 * 지금은 메모리에만 둡니다. 앱을 다시 시작하면 다시 로그인해야 합니다.
 * 카카오·네이버 로그인을 붙일 때 expo-secure-store로 기기 보안 저장소에 보관합니다
 * (네이티브 모듈이라 개발 빌드를 다시 만들어야 하므로 그때 함께 추가).
 */
export type Session = { accessToken: string; refreshToken: string };

type Listener = () => void;

export function createSessionStore() {
  let current: Session | null = null;
  const listeners = new Set<Listener>();

  return {
    get: () => current,
    set(next: Session | null) {
      current = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;

export const sessionStore = createSessionStore();
