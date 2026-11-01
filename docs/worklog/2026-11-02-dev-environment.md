# 2026-11-02 기본 개발 환경 구축

`설계계획서.pdf`와 `2차 설계계획서 발표.pdf`를 바탕으로 메인 개발자 2명이 바로 기능 개발을 시작할 수 있는 환경을 만든 기록입니다. 도메인 기능(로그인, 지도, 메모 등)은 이번 범위에 포함하지 않았습니다.

## 요약

- pnpm 모노레포에 Expo 앱, Express API, 공용 패키지, PostGIS 로컬 DB, CI, 협업 문서를 구성했습니다.
- Android 에뮬레이터와 iOS 시뮬레이터 모두 앱 → API → DB 연결을 확인했습니다.
- 초기 커밋은 `cd693d3`입니다. 이 기록을 작성한 시점에는 GitHub에 올리기 전이라 CI가 한 번도 실행되지 않았습니다.

## 결정 사항

### 설계 문서 기준

두 문서가 다르면 더 최신인 2차 발표를 따르기로 했습니다. 전체 비교표는 [제품 기준 문서](../product-baseline.md)에 있습니다. 환경 구성에 직접 영향을 준 차이는 다음과 같습니다.

| 항목    | 1차 계획서        | 2차 발표 (기준)                 | 환경에 반영한 내용                 |
| ------- | ----------------- | ------------------------------- | ---------------------------------- |
| AI 판정 | OpenAI Moderation | Gemini Flash                    | `GEMINI_API_KEY` 자리 마련         |
| 판정    | 3단계             | 4단계 (긴급차단 추가)           | `ModerationVerdict` 타입           |
| 인증    | Firebase Auth     | 카카오·네이버 OAuth 2.0 + JWT   | `KAKAO_*`, `NAVER_*`, `JWT_SECRET` |
| 위치    | 서버에 GPS 보관   | 100m 격자, 좌표 폐기, 격자 ID만 | 로그 좌표 제거, `GRID_SIZE_METERS` |

1차 계획서에만 있는 챌린지·업적·상점, S3, FCM은 넣지 않았습니다.

### 사용자가 선택한 항목

| 항목      | 선택                                                        |
| --------- | ----------------------------------------------------------- |
| 앱 방식   | Expo Dev Client                                             |
| 로컬 DB   | Docker Compose + Colima                                     |
| 역할 분담 | 미정. 폴더 구분과 PR 리뷰 1명 규칙만 두고 CODEOWNERS는 주석 |
| 저장소    | `~/Projects/echo`, GitHub 연결은 나중에                     |

### 구현 중 정한 항목

| 항목           | 결정                      | 이유                                                                |
| -------------- | ------------------------- | ------------------------------------------------------------------- |
| Node           | 24.22.2                   | 최신 LTS인 26에는 pnpm 설치에 쓰는 corepack이 포함되어 있지 않음    |
| DB 이미지      | `imresamu/postgis:18-3.6` | `postgis/postgis:18-3.6`은 amd64 전용이고, 이 이미지는 arm64도 지원 |
| DB 볼륨 경로   | `/var/lib/postgresql`     | PostgreSQL 18부터 경로가 변경됨                                     |
| pnpm 설정      | `pnpm-workspace.yaml`     | `nodeLinker: hoisted`와 `allowBuilds`(esbuild)를 이 파일에 둠       |
| 로그 좌표 제거 | 키를 재귀적으로 제거      | pino `redact`는 깊이를 지정해야 해서 중첩된 좌표를 놓칠 수 있음     |
| 요청 로그      | `path`만 기록             | 쿼리스트링에 좌표가 포함될 수 있음                                  |
| 번들 ID        | `com.appletree.echo`      | 임시 값. 스토어 등록 전에 확정 필요                                 |

## 구성 결과

```
echo/
├─ apps/
│  ├─ mobile/      Expo 앱: 지도·내 기록·설정 탭, 서버 연결 상태 표시
│  └─ api/         Express: /health, 환경변수 검증, 로거, DB 연결, 마이그레이션
├─ packages/
│  └─ shared/      앱·서버 공용 상수와 zod 스키마
├─ docs/           제품 기준 문서, 설치 절차, 작업 기록
├─ .github/        CI, PR 템플릿, CODEOWNERS 템플릿
├─ docker-compose.yml
├─ CONTRIBUTING.md
├─ CLAUDE.md
└─ README.md
```

### 주요 버전

| 구분 | 버전                                                             |
| ---- | ---------------------------------------------------------------- |
| 공통 | Node 24.22.2, pnpm 12.16.1, TypeScript 6.0, zod 4                |
| 앱   | Expo SDK 58, React Native 0.88.1, React 19.3, expo-router 58     |
| 서버 | Express 5, Drizzle ORM 0.45, drizzle-kit 0.31, pino 10, Vitest 5 |
| DB   | PostgreSQL 18, PostGIS 3.6.1                                     |
| 빌드 | Xcode 26.6, Android 에뮬레이터 API 35                            |

### 구현한 코드

- **`packages/shared`**: 메모 길이, 공개 시간, 격자 크기, 자동 비공개 신고 수 상수와 4단계 판정, `/health` 응답 스키마
- **`apps/api`**: `GET /health`는 PostGIS 버전을 조회해 정상이면 200, DB 오류면 503을 반환합니다. 오류 내용은 응답에 노출하지 않습니다.
- **DB**: 첫 마이그레이션은 `CREATE EXTENSION IF NOT EXISTS postgis`만 수행합니다. 도메인 테이블은 ERD 확정 후 추가합니다.
- **`apps/mobile`**: 플레이스홀더 탭 3개와 서버 연결 상태 카드. 색상은 발표 자료에서 추출한 브랜드 색 `#00A466`을 사용합니다.
- **협업**: 브랜치·커밋·리뷰·마이그레이션 충돌 규칙, PR 템플릿, CI 워크플로

## 이 Mac에서 변경한 내용

저장소 밖에서 변경한 항목입니다.

- `brew install fnm colima docker docker-compose`
- fnm으로 Node 24.22.2 설치, corepack으로 pnpm 활성화. 기존 `/usr/local/bin/node`(20.15.1)는 그대로 둠
- `~/.docker/config.json` 새로 생성 (`docker compose` 플러그인 경로)
- Colima VM 시작 (CPU 2개, 메모리 4GB)

`~/.zshrc`는 수정하지 않았습니다. 필요한 설정은 [설치 절차](../setup.md)에 있습니다.

## 검증 결과

| 항목                                     | 결과                                                       |
| ---------------------------------------- | ---------------------------------------------------------- |
| 포맷, 린트, 타입 검사                    | 통과                                                       |
| 테스트                                   | 8개 통과 (shared 2, api 6)                                 |
| `expo-doctor`                            | 20개 항목 통과. `expo-symbols` 복구 후에는 재실행하지 못함 |
| 실제 서버 `/health`                      | `{"status":"ok","db":"ok","postgis":"3.6.1"}`              |
| 좌표 로그                                | `?lat=&lng=` 요청 후 서버 로그에 좌표 없음                 |
| Android 에뮬레이터 (Medium Phone API 35) | 앱 화면에 `서버 정상 · PostGIS 3.6.1` 표시                 |
| iOS 시뮬레이터 (iPhone 17 Pro, iOS 26.5) | 앱 화면에 `서버 정상 · PostGIS 3.6.1` 표시                 |
| 새 clone 재현                            | 설치, 검사, 마이그레이션, `/health` 통과                   |

## 작업 중 발생한 문제

| 문제                                 | 원인                                                               | 조치                                                  |
| ------------------------------------ | ------------------------------------------------------------------ | ----------------------------------------------------- |
| `docker compose` 인식 안 됨          | Homebrew 설치 시 CLI 플러그인 경로가 등록되지 않음                 | `~/.docker/config.json`에 경로 추가                   |
| arm64에서 사용할 PostGIS 이미지 없음 | `postgis/postgis:18-3.6`이 amd64 전용                              | `imresamu/postgis:18-3.6`으로 변경                    |
| `pnpm install` 실패                  | pnpm이 esbuild 설치 스크립트를 차단                                | `allowBuilds`에 esbuild만 허용                        |
| 앱 설치 실패 (첫 Android 빌드)       | 약 24분 빌드하는 동안 에뮬레이터가 종료됨                          | 에뮬레이터를 다시 켜서 APK 설치                       |
| 앱 렌더링 오류                       | 템플릿 정리 때 삭제한 `expo-symbols`가 Android 탭 아이콘에 필요    | 패키지 복구 후 재빌드                                 |
| 앱 연결을 잘못 판단                  | 서버 로그의 `/health` 기록이 앱이 아닌 직접 보낸 `curl` 요청이었음 | 오류 수정 후 앱 화면 텍스트와 스크린샷으로 다시 확인  |
| 검사 없이 커밋됨                     | zsh에서 명령을 담은 변수가 풀리지 않아 검사가 실행되지 않음        | 검사 통과를 조건으로 커밋 수정                        |
| `.Rhistory`가 커밋에 포함됨          | 작업 중 생긴 빈 파일이 `git add -A`에 포함됨                       | 추적 해제 후 `.gitignore`에 추가                      |
| `git`이 라이선스 안내와 함께 실패    | 작업 중 Xcode 설치로 개발자 도구 경로가 변경됨                     | Command Line Tools의 git으로 진행, 이후 사용자가 동의 |

## 남은 일

### GitHub 연결 전

- 개인 이메일이 공개되지 않도록 커밋 작성자 이메일을 GitHub `noreply` 주소로 변경했습니다.

### 아직 확인하지 못한 항목

- GitHub Actions CI 실행
- `docs/setup.md`의 도구 설치 단계를 다른 Mac에서 처음부터 따라 하는 과정
- 실기기 실행

### 다음 개발 작업

일정상 3~4개월차 MVP 기반 구간입니다.

1. ERD와 API 명세 확정
2. 카카오 지도 연동 방식 결정 (WebView 또는 네이티브 SDK)
3. 카카오·네이버·Gemini 키 발급
4. 소셜 로그인, 메모 작성·조회, 1차 규칙 필터 + AI 판정

### 정리할 임시 값

- 번들 ID `com.appletree.echo` 확정
- 앱 아이콘을 Expo 기본 이미지에서 교체
- 역할이 정해지면 `.github/CODEOWNERS` 작성
- 설치 시 표시되는 `react-dom` 버전 불일치 경고 확인 (현재 빌드와 실행에는 영향 없음)
