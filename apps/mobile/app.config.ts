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

  return {
    ...config,
    name: config.name ?? 'Echo',
    slug: config.slug ?? 'echo',
    ios: {
      ...config.ios,
      ...(appleTeamId && { appleTeamId }),
      ...(iosBundleId && { bundleIdentifier: iosBundleId }),
    },
  };
};
