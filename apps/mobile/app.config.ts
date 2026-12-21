import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json을 기본값으로 쓰고, 개발자마다 다른 값만 환경변수로 덧붙입니다.
 * Expo CLI가 apps/mobile/.env를 읽은 뒤 이 파일을 실행합니다.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  // 개인 Apple 개발자 계정의 Team ID입니다. 저장소에 커밋하지 않고 .env에 둡니다.
  // EXPO_PUBLIC_ 접두사를 붙이지 않아 앱 번들에는 포함되지 않습니다.
  const appleTeamId = process.env.APPLE_TEAM_ID || undefined;
  // 무료 Apple 계정(Personal Team)은 번들 ID 하나를 한 팀만 등록할 수 있어서,
  // 팀원마다 다른 값을 쓸 수 있게 합니다. 비워 두면 app.json의 값을 씁니다.
  const iosBundleId = process.env.IOS_BUNDLE_ID || undefined;

  // 카카오 개발자 콘솔의 네이티브 앱 키입니다. 저장소에 커밋하지 않고 .env에 둡니다.
  // 키가 없으면 카카오 플러그인을 넣지 않아, 키가 없는 개발자도 앱을 빌드할 수 있습니다(카카오 로그인만 안 됩니다).
  const kakaoNativeAppKey = process.env.KAKAO_NATIVE_APP_KEY || undefined;

  // 네이버 개발자센터의 애플리케이션 정보입니다. 저장소에 커밋하지 않고 .env에 둡니다.
  // 네이버 SDK는 앱을 켤 때 Client ID와 Client Secret을 모두 요구해서, Secret도 앱에 포함됩니다(꺼내 볼 수 있음).
  // 키가 없으면 네이버 플러그인을 넣지 않아, 키가 없는 개발자도 앱을 빌드할 수 있습니다(네이버 로그인만 안 됩니다).
  const naverClientId = process.env.NAVER_CLIENT_ID || undefined;
  const naverClientSecret = process.env.NAVER_CLIENT_SECRET || undefined;
  const naverEnabled = Boolean(naverClientId && naverClientSecret);
  // 네이버 개발자센터 iOS 환경에 등록한 URL 스킴과 같아야 합니다. 비밀값이 아닙니다.
  const NAVER_URL_SCHEME = 'echonaverlogin';

  return {
    ...config,
    name: config.name ?? 'Echo',
    slug: config.slug ?? 'echo',
    ios: {
      ...config.ios,
      ...(appleTeamId && { appleTeamId }),
      ...(iosBundleId && { bundleIdentifier: iosBundleId }),
    },
    // 앱 실행 중에 로그인 SDK를 초기화하는 데 필요합니다.
    // 카카오 네이티브 앱 키는 앱 안에 원래 포함되는 공개 식별자이고(카카오 URL 스킴), REST API 키는 앱에 넣지 않습니다.
    // 네이버 Client Secret은 위 설명대로 SDK 때문에 앱에 포함됩니다.
    extra: {
      ...config.extra,
      ...(kakaoNativeAppKey && { kakaoNativeAppKey }),
      ...(naverEnabled && {
        naverClientId,
        naverClientSecret,
        naverUrlScheme: NAVER_URL_SCHEME,
      }),
    },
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
      ...(naverEnabled
        ? [
            ['@react-native-seoul/naver-login', { urlScheme: NAVER_URL_SCHEME }] as [
              string,
              Record<string, unknown>,
            ],
            // 위 플러그인이 넣지 못하는 Scene 방식 복귀 주소 연결을 추가합니다.
            ['./plugins/with-naver-scene-url', { urlScheme: NAVER_URL_SCHEME }] as [
              string,
              Record<string, unknown>,
            ],
          ]
        : []),
    ],
  };
};
