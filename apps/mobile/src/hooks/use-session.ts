import { useSyncExternalStore } from 'react';

import { sessionStore } from '@/lib/session';

/** 현재 로그인 세션. 로그인·로그아웃·토큰 재발급 시 다시 렌더링됩니다. */
export function useSession() {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.get, sessionStore.get);
}

/** 기기에 저장된 세션을 불러오는 일이 끝났는지. 끝나기 전에는 로그인 여부를 판단하지 마세요. */
export function useSessionReady() {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.isReady, sessionStore.isReady);
}
