/**
 * 로그인 세션 (Echo 액세스·리프레시 토큰).
 *
 * 값은 메모리에 두고, 저장 장치(SessionStorage)가 연결되면 바뀔 때마다 기기 보안 저장소에도 기록합니다.
 * 저장 장치는 앱을 켤 때 `connect()`로 한 번 연결하며, 연결하면 저장된 세션을 불러옵니다.
 * 저장 장치를 연결하지 않으면 예전처럼 메모리에만 있습니다(테스트·저장 장치를 쓸 수 없는 환경).
 *
 * 토큰은 로그에 남기지 않습니다. 저장 오류도 내용 없이 삼킵니다.
 */
export type Session = { accessToken: string; refreshToken: string };

/** 세션을 기기에 보관하는 장치. 실제 구현은 `session-storage.ts`(expo-secure-store)입니다. */
export type SessionStorage = {
  load(): Promise<Session | null>;
  save(session: Session | null): Promise<void>;
};

type Listener = () => void;

export function createSessionStore() {
  let current: Session | null = null;
  let storage: SessionStorage | null = null;
  // 저장 장치가 없으면 불러올 것이 없으므로 처음부터 준비된 상태입니다.
  let ready = true;
  const listeners = new Set<Listener>();

  const notify = () => listeners.forEach((listener) => listener());

  return {
    get: () => current,
    set(next: Session | null) {
      current = next;
      // 불러오는 중에 로그인·로그아웃하면 불러온 값이 그 결과를 덮어쓰지 않게 합니다.
      ready = true;
      notify();
      // 저장 실패(저장소 오류)는 이번 실행의 로그인에는 영향이 없으므로 조용히 넘깁니다.
      storage?.save(next).catch(() => {});
    },
    /** 저장된 세션을 불러올 준비가 끝났는지. 끝나기 전에는 로그인 여부를 판단하지 않습니다. */
    isReady: () => ready,
    /** 저장 장치를 연결하고 저장된 세션을 불러옵니다. 읽기에 실패하면 로그아웃 상태로 시작합니다. */
    async connect(next: SessionStorage) {
      storage = next;
      ready = false;
      notify();
      let loaded: Session | null;
      try {
        loaded = await next.load();
      } catch {
        loaded = null;
      }
      // 불러오는 동안 set()이 불렸다면(ready가 이미 true) 그 값을 그대로 둡니다.
      if (!ready) {
        current = loaded;
        ready = true;
        notify();
      }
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
