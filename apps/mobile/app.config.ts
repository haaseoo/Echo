import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json을 기본값으로 쓰고, 개발자마다 다른 값만 환경변수로 덧붙입니다.
 * Expo CLI가 apps/mobile/.env를 읽은 뒤 이 파일을 실행합니다.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  // 개인 Apple 개발자 계정의 Team ID입니다. 저장소에 커밋하지 않고 .env에 둡니다.
  // EXPO_PUBLIC_ 접두사를 붙이지 않아 앱 번들에는 포함되지 않습니다.
  const appleTeamId = process.env.APPLE_TEAM_ID || undefined;

  // 카카오 개발자 콘솔의 네이티브 앱 키입니다. 저장소에 커밋하지 않고 .env에 둡니다.
  // 키가 없으면 카카오 플러그인을 넣지 않아, 키가 없는 개발자도 앱을 빌드할 수 있습니다(카카오 로그인만 안 됩니다).
  const kakaoNativeAppKey = process.env.KAKAO_NATIVE_APP_KEY || undefined;

  return {
    ...config,
    name: config.name ?? 'Echo',
    slug: config.slug ?? 'echo',
    ios: { ...config.ios, ...(appleTeamId && { appleTeamId }) },
    // 앱 실행 중에 카카오 SDK를 초기화하는 데 필요합니다. 네이티브 앱 키는 앱 안에 원래 포함되는
    // 공개 식별자이고(카카오 URL 스킴), 비밀값인 REST API 키·시크릿은 앱에 넣지 않습니다.
    extra: { ...config.extra, ...(kakaoNativeAppKey && { kakaoNativeAppKey }) },
    plugins: [
      ...(config.plugins ?? []),
      // 개발 빌드의 네트워크 검사 기능은 카카오 SDK(Alamofire)의 요청을 가로채다 앱이 종료되는 문제가 있어 끕니다.
      ['expo-build-properties', { ios: { networkInspector: false } }] as [
        string,
        Record<string, unknown>,
      ],
      ...(kakaoNativeAppKey
        ? [
            [
              '@react-native-kakao/core',
              {
                nativeAppKey: kakaoNativeAppKey,
                // 카카오톡 앱으로 로그인한 뒤 우리 앱으로 돌아오는 연결(iOS)과 인증 결과를 받는 화면(Android)
                ios: { handleKakaoOpenUrl: true },
                android: { authCodeHandlerActivity: true },
              },
            ] as [string, Record<string, unknown>],
          ]
        : []),
    ],
  };
};
