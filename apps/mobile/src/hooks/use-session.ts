import { useSyncExternalStore } from 'react';

import { sessionStore } from '@/lib/session';

/** 현재 로그인 세션. 로그인·로그아웃·토큰 재발급 시 다시 렌더링됩니다. */
export function useSession() {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.get, sessionStore.get);
}
