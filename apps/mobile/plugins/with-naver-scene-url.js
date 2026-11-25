/**
 * 네이버 로그인 결과를 받는 연결을 SceneDelegate에 추가하는 config plugin.
 *
 * 이 앱은 iOS의 Scene 방식을 쓰므로 `echonaverlogin://...` 같은 복귀 주소가 AppDelegate가 아니라
 * SceneDelegate의 `scene(_:openURLContexts:)`로 들어옵니다. @react-native-seoul/naver-login의 플러그인은
 * AppDelegate만 고치므로 SDK가 결과를 받지 못해 로그인이 끝나지 않고 멈춥니다.
 * ios/는 생성물이라 직접 고치지 않고 prebuild 때 이 플러그인이 파일을 고칩니다.
 */
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = '// naver-login: scene url';

function patch(contents, urlScheme) {
  if (contents.includes(MARKER)) return contents;
  if (!contents.includes('// Extension point for config plugins.')) {
    throw new Error(
      '[with-naver-scene-url] SceneDelegate.swift의 모양이 달라 네이버 복귀 주소 연결을 넣지 못했습니다.',
    );
  }
  const withImports = contents.replace(
    'internal import Expo',
    'internal import Expo\nimport NaverThirdPartyLogin\nimport UIKit',
  );
  return withImports.replace(
    '// Extension point for config plugins.',
    `// Extension point for config plugins.
  ${MARKER}
  override func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    // 네이버 로그인 결과는 네이버 SDK에 전달하고, 나머지 주소는 기존 처리(Expo)로 넘깁니다.
    let others = URLContexts.filter { context in
      guard context.url.scheme == "${urlScheme}" else { return true }
      _ = NaverThirdPartyLoginConnection.getSharedInstance().application(
        UIApplication.shared, open: context.url, options: [:])
      return false
    }
    if !others.isEmpty {
      super.scene(scene, openURLContexts: Set(others))
    }
  }`,
  );
}

module.exports = function withNaverSceneUrl(config, { urlScheme }) {
  if (!urlScheme) throw new Error('[with-naver-scene-url] urlScheme이 필요합니다.');
  return withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const file = path.join(
        modConfig.modRequest.platformProjectRoot,
        modConfig.modRequest.projectName,
        'SceneDelegate.swift',
      );
      fs.writeFileSync(file, patch(fs.readFileSync(file, 'utf8'), urlScheme));
      return modConfig;
    },
  ]);
};
