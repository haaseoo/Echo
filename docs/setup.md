# 개발 환경 설치

macOS(Apple Silicon) 기준입니다. 순서대로 실행하면 서버와 DB까지 동작합니다.

## 1. 도구 설치

```sh
brew install fnm colima docker docker-compose
```

`~/.zshrc`에 다음 줄을 추가하고 터미널을 새로 엽니다. 폴더에 들어가면 `.nvmrc`의 Node 버전으로 자동 전환됩니다.

```sh
eval "$(fnm env --use-on-cd --shell zsh)"
```

`~/.docker/config.json`에 다음 설정을 추가해 `docker compose` 명령을 활성화합니다. 파일이 이미 있으면 기존 내용을 유지하고 이 항목만 추가합니다.

```json
{
  "cliPluginsExtraDirs": ["/opt/homebrew/lib/docker/cli-plugins"]
}
```

## 2. 저장소 준비

```sh
cd echo
fnm install
corepack enable pnpm
pnpm install
cp .env.example .env
```

`.env`의 `JWT_SECRET`에 32자 이상 무작위 값을 넣습니다. 비어 있으면 서버가 시작되지 않습니다.

```sh
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

`GEMINI_API_KEY`가 비어 있으면 AI 판정을 할 수 없어 모든 메모가 보류됩니다. `KAKAO_APP_ID`가 비어 있으면 카카오 로그인을 거절합니다.

소셜 로그인 키 없이 앱에서 메모 작성을 확인하려면 `DEV_LOGIN_ENABLED=true`로 둡니다. Gemini 키 없이 게시까지 확인하려면 `DEV_AUTO_PUBLISH=true`도 둡니다(규칙 필터만 통과하면 공개). 로그인 화면에 `새 테스트 계정으로 시작하기` 버튼이 나타나고, 누를 때마다 빈 계정이 새로 만들어집니다(개발 빌드에서만). 운영 서버에서는 켜지 않습니다.

## 3. DB와 서버 실행

```sh
colima start --cpu 2 --memory 4   # Mac을 재시작한 뒤에는 다시 실행합니다
pnpm db:up
pnpm db:migrate
pnpm dev:api
```

다른 터미널에서 확인합니다.

```sh
curl localhost:4000/health
# {"status":"ok","db":"ok","postgis":"3.6.x"}
```

## 4. 앱 실행

Expo Go가 아니라 개발 빌드(Dev Client)를 사용합니다. 처음 한 번과 네이티브 모듈을 추가했을 때만 빌드합니다.

**Android**: Android Studio로 SDK와 에뮬레이터를 설치하고 `ANDROID_HOME`을 설정합니다.

```sh
pnpm android      # 에뮬레이터에 빌드 후 설치, 번들러까지 실행
```

이후 일상 개발에서는 `pnpm dev:mobile`만 실행하면 됩니다.

**iOS**: App Store에서 Xcode를 설치한 뒤 `pnpm ios`를 실행합니다. Xcode 없이 빌드하려면 EAS 클라우드 빌드를 사용합니다. 실기기에 설치하려면 `apps/mobile/.env`의 `APPLE_TEAM_ID`에 본인 Apple 개발자 계정의 Team ID를 넣습니다. 이 값은 `app.config.ts`에서 읽으며 커밋하지 않습니다. 무료 Apple 계정을 쓰는데 `com.appletree.echo`를 이미 다른 팀원이 등록했다면 `IOS_BUNDLE_ID`에 `com.appletree.echo.<이름>`처럼 본인만 쓰는 번들 ID를 넣습니다.

**실기기**: 따로 설정하지 않아도 됩니다. 앱은 Metro에 접속한 주소로 API 서버(포트 4000)에도 접속하므로, Wi-Fi든 USB 케이블이든 Metro에 연결되면 API에도 연결됩니다. 기기끼리 통신을 막는 Wi-Fi(학교·회사 등)에서는 USB 케이블로 연결합니다.

개발 빌드의 지도 탭에 `서버 정상 · PostGIS 3.6.x`가 표시되면 앱과 서버가 연결된 것입니다.

## 5. 지도

지도 탭은 MapLibre GL JS로 그리며 따로 설정할 것이 없습니다(키 없음). 지도 데이터는 오픈스트리트맵 기반의 [OpenFreeMap](https://openfreemap.org)에서 받습니다. 색과 표시 항목은 `apps/mobile/src/lib/maplibre-map-html.ts`에 있습니다.

## 문제 해결

| 증상                                      | 해결                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------- |
| `Cannot connect to the Docker daemon`     | `colima start`                                                                        |
| `docker: unknown command: compose`        | 1단계의 `~/.docker/config.json` 설정 확인                                             |
| `/health`가 503 반환                      | `pnpm db:up && pnpm db:migrate`                                                       |
| 서버 시작 시 `JWT_SECRET` 오류            | 2단계의 `JWT_SECRET` 설정 확인                                                        |
| API 테스트가 `relation does not exist`    | `pnpm db:migrate`로 최신 마이그레이션 적용                                            |
| `서버의 개발용 로그인이 꺼져 있어요` 표시 | 루트 `.env`의 `DEV_LOGIN_ENABLED=true` 후 `pnpm dev:api` 재시작                       |
| 라우트 파일을 옮긴 뒤 빈 화면             | 개발 메뉴에서 Reload (Fast Refresh가 라우트 이동을 반영하지 못함)                     |
| 실기기에 `Could not reach http://…:8081`  | Mac 주소가 바뀌었는데 앱이 예전 주소를 기억함. 개발 메뉴의 서버 목록에서 새 주소 선택 |
| 앱에 `서버에 연결할 수 없음` 표시         | `pnpm dev:api` 실행 여부와 `.env`의 `EXPO_PUBLIC_API_URL`(개발 중에는 비워 둠) 확인   |
| `git`이 Xcode 라이선스 안내와 함께 실패   | `sudo xcodebuild -license`로 동의 (Xcode 설치 직후 필요)                              |
| 5432 포트 충돌                            | 로컬에서 실행 중인 다른 Postgres 종료                                                 |
| `지도를 불러오지 못했습니다` 표시         | 기기의 인터넷 연결 확인 후 다시 시도                                                  |
