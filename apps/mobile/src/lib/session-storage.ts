import * as SecureStore from 'expo-secure-store';

import type { Session, SessionStorage } from './session';

const KEY = 'echo.session';

/** 저장된 값이 세션 모양인지 확인합니다. 모양이 다르면 없는 것으로 봅니다. */
function parse(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === 'object' &&
      value !== null &&
      typeof (value as Session).accessToken === 'string' &&
      typeof (value as Session).refreshToken === 'string'
    ) {
      const { accessToken, refreshToken } = value as Session;
      return { accessToken, refreshToken };
    }
  } catch {
    // 깨진 값은 없는 것으로 봅니다.
  }
  return null;
}

/** 기기 보안 저장소(iOS 키체인, Android 키스토어)에 세션을 보관합니다. */
export const secureSessionStorage: SessionStorage = {
  async load() {
    return parse(await SecureStore.getItemAsync(KEY));
  },
  async save(session) {
    if (session === null) {
      await SecureStore.deleteItemAsync(KEY);
      return;
    }
    await SecureStore.setItemAsync(KEY, JSON.stringify(session));
  },
};
