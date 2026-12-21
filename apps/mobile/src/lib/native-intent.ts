/**
 * 네이버 로그인이 끝나거나 취소되면 네이버 SDK가 `echonaverlogin://...` 주소로 앱을 다시 엽니다.
 * 화면 경로가 아니므로 그대로 두면 Expo Router가 "없는 화면(Unmatched Route)"을 보여 줍니다.
 * 이 값은 app.config.ts의 NAVER_URL_SCHEME(네이버 개발자센터에 등록한 URL 스킴)과 같아야 합니다.
 */
const NAVER_URL_PREFIX = 'echonaverlogin://';

/**
 * 앱 밖에서 들어온 주소를 화면 경로로 바꿉니다(Expo Router의 `+native-intent`에서 사용).
 * 네이버 로그인 복귀 주소는 무시하고(null), 앱을 그 주소로 처음 켠 경우에만 첫 화면으로 보냅니다.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  if (path.toLowerCase().startsWith(NAVER_URL_PREFIX)) return initial ? '/' : null;
  return path;
}
