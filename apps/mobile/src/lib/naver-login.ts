import NaverLogin from '@react-native-seoul/naver-login';
import Constants from 'expo-constants';

/** 이 빌드에 네이버 Client ID·Secret이 없어 네이버 로그인을 쓸 수 없을 때 던집니다. */
export class NaverNotConfiguredError extends Error {
  constructor() {
    super('네이버 Client ID·Secret이 설정되지 않았습니다.');
  }
}

/** 네이버 로그인이 끝나지 못했을 때 던집니다. 코드에 취소 여부만 담고, 토큰이나 SDK 원문은 담지 않습니다. */
export class NaverLoginError extends Error {
  constructor(readonly code: 'Naver-Cancelled' | 'Naver-Failed') {
    super(code);
  }
}

let initialized = false;

/** SDK를 앱을 켠 뒤 처음 쓸 때 한 번만 초기화합니다. */
function ensureInitialized() {
  if (initialized) return;
  const extra = Constants.expoConfig?.extra;
  const consumerKey: unknown = extra?.naverClientId;
  const consumerSecret: unknown = extra?.naverClientSecret;
  const serviceUrlSchemeIOS: unknown = extra?.naverUrlScheme;
  if (
    typeof consumerKey !== 'string' ||
    typeof consumerSecret !== 'string' ||
    typeof serviceUrlSchemeIOS !== 'string' ||
    !consumerKey ||
    !consumerSecret ||
    !serviceUrlSchemeIOS
  ) {
    throw new NaverNotConfiguredError();
  }
  NaverLogin.initialize({ appName: 'Echo', consumerKey, consumerSecret, serviceUrlSchemeIOS });
  initialized = true;
}

/**
 * 네이버 로그인 화면을 띄우고 네이버 액세스 토큰을 받습니다.
 * 서버는 이 토큰으로 네이버 고유 ID만 확인합니다. 프로필·이메일은 요청하지도 저장하지도 않습니다.
 * 토큰은 서버에 보내는 데만 쓰고 저장하거나 로그에 남기지 않습니다.
 */
export async function getNaverAccessToken(): Promise<string> {
  ensureInitialized();
  const result = await NaverLogin.login();
  if (result.isSuccess && result.successResponse) return result.successResponse.accessToken;
  throw new NaverLoginError(result.failureResponse?.isCancel ? 'Naver-Cancelled' : 'Naver-Failed');
}

/** 기기의 SDK에 남은 네이버 로그인 정보를 지웁니다(연동 해제는 하지 않습니다). 서버 확인이 끝난 뒤에만 부르세요. */
export async function clearNaverSession(): Promise<void> {
  try {
    await NaverLogin.logout();
  } catch {
    // 이미 로그아웃된 상태 등은 신경 쓰지 않습니다.
  }
}
