# Echo

위치 기반 익명·휘발 메모 앱. pnpm 모노레포: `apps/mobile`(Expo), `apps/api`(Express + Drizzle), `packages/shared`.

서비스 규칙은 `docs/decisions/mvp-policies.md`, 협업 규칙은 `CONTRIBUTING.md`를 따른다. `docs/product-baseline.md`는 설계 배경 자료다. DB 구조는 `docs/architecture/`, API는 `docs/api/openapi.yaml`에 있다.

## 명령어

- 검사: `pnpm lint && pnpm typecheck && pnpm test`
- 실행: `pnpm db:up && pnpm db:migrate`, `pnpm dev:api`, `pnpm dev:mobile`
- 앱 패키지 추가: `apps/mobile`에서 `npx expo install <package>` (SDK 호환 버전을 맞추기 위해 `pnpm add` 대신 사용)
- 앱 진단: `apps/mobile`에서 `npx expo-doctor`

## 반드시 지킬 규칙

- 원본 GPS 좌표를 DB와 로그에 저장하지 않는다. 메모에는 격자 ID만 저장한다.
- 로그에 요청 본문, 쿼리스트링, 좌표를 넣지 않는다. 로그 메시지 문자열에도 넣지 않는다.
- 메모 길이, 공개 시간, 격자 크기, 판정 단계 값은 `packages/shared`에 정의된 것만 사용한다. 팀 미확정 값은 `PROVISIONAL`에 둔다.
- 좌표와 격자 ID는 POST 본문으로만 받는다. URL 경로와 쿼리스트링에 넣지 않는다.
- 판정이 `publish`가 아닌 메모는 공개하지 않는다. 검토가 지연되어도 자동 공개하지 않는다.
- 친구, DM처럼 지속적인 관계를 전제로 하는 기능을 추가하지 않는다.

## Expo

- SDK마다 API가 바뀌므로 `apps/mobile/package.json`의 버전에 맞는 https://docs.expo.dev/versions/ 문서를 확인한다.
- `ios/`와 `android/`는 생성물이다. 직접 수정하지 말고 `app.json`과 config plugin으로 설정한다.
- 라우트는 `src/app/`에만 둔다. 네이티브 코드가 있는 라이브러리를 추가하면 개발 빌드를 다시 만든다.
