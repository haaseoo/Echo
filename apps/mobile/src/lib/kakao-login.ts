import { initializeKakaoSDK } from '@react-native-kakao/core';
import { login, logout } from '@react-native-kakao/user';
import Constants from 'expo-constants';

/** 이 빌드에 카카오 네이티브 앱 키가 없어 카카오 로그인을 쓸 수 없을 때 던집니다. */
export class KakaoNotConfiguredError extends Error {
  constructor() {
    super('카카오 네이티브 앱 키가 설정되지 않았습니다.');
  }
}

let initializing: Promise<void> | null = null;

/** SDK를 앱을 켠 뒤 처음 쓸 때 한 번만 초기화합니다. 실패하면 다음에 다시 시도합니다. */
function ensureInitialized(): Promise<void> {
  const appKey: unknown = Constants.expoConfig?.extra?.kakaoNativeAppKey;
  if (typeof appKey !== 'string' || appKey === '')
    return Promise.reject(new KakaoNotConfiguredError());
  initializing ??= initializeKakaoSDK(appKey).catch((error: unknown) => {
    initializing = null;
    throw error;
  });
  return initializing;
}

/**
 * 카카오 로그인 화면을 띄우고 카카오 액세스 토큰을 받습니다.
 * 이름·이메일 같은 동의항목(scopes)은 요청하지 않습니다. 서버는 토큰으로 카카오 고유 ID만 확인합니다.
 * 토큰은 서버에 보내는 데만 쓰고 저장하거나 로그에 남기지 않습니다.
 */
export async function getKakaoAccessToken(): Promise<string> {
  await ensureInitialized();
  const token = await login();
  return token.accessToken;
}

/** 기기의 SDK에 남은 카카오 로그인 정보를 지웁니다. 서버 확인이 끝난 뒤에만 부르세요. 실패해도 무시합니다. */
export async function clearKakaoSession(): Promise<void> {
  try {
    await logout();
  } catch {
    // 이미 로그아웃된 상태 등은 신경 쓰지 않습니다.
  }
}
