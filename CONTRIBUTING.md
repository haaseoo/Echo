# 기여 가이드

메인 개발자 2명을 기준으로 한 규칙입니다.

## 브랜치

`main`은 항상 실행 가능한 상태로 유지하고 직접 push하지 않습니다. GitHub 저장소를 만든 뒤 브랜치 보호 규칙을 켭니다.

| 접두사   | 용도             | 예시                |
| -------- | ---------------- | ------------------- |
| `feat/`  | 기능 추가        | `feat/memo-create`  |
| `fix/`   | 버그 수정        | `fix/ttl-extension` |
| `chore/` | 설정, 문서, 정리 | `chore/ci-cache`    |

## 커밋

[Conventional Commits](https://www.conventionalcommits.org/) 형식을 사용합니다. 설명은 한국어로 작성해도 됩니다.

```
feat(api): 메모 작성 API 추가
fix(mobile): 답장 후 남은 시간 표시 오류 수정
```

범위는 `api`, `mobile`, `shared`, `docs`, `ci` 중에서 고릅니다.

## Pull Request

1. 작은 단위로 나눠 PR을 엽니다.
2. `pnpm lint && pnpm typecheck && pnpm test`를 통과시킵니다.
3. 다른 개발자 1명의 승인을 받습니다.
4. Squash merge로 병합합니다.

위치, 인증, 콘텐츠 판정을 다루는 PR은 [MVP 정책 결정](docs/decisions/mvp-policies.md)의 규칙을 지키는지 리뷰에서 함께 확인합니다.

API 테스트는 같은 PostgreSQL 서버의 테스트 전용 DB(`echo_test`)를 사용합니다. 테스트 시작 시 DB가 없으면 만들고 마이그레이션을 적용하며, 테스트마다 트랜잭션을 롤백합니다. 개발 DB(`echo`)의 데이터는 테스트에 영향을 주지 않습니다. `pnpm db:up`으로 DB 컨테이너만 실행되어 있으면 됩니다.

## DB 마이그레이션

- `apps/api/src/db/schema.ts`를 수정한 뒤 `pnpm db:generate`로 파일을 생성합니다.
- 이미 `main`에 병합된 마이그레이션은 수정하지 않고 새 마이그레이션을 추가합니다.
- 두 브랜치가 동시에 마이그레이션을 추가해 충돌하면, 늦게 병합하는 쪽이 자신의 마이그레이션 파일과 `drizzle/meta`의 변경을 되돌리고 `main`을 반영한 뒤 `pnpm db:generate`를 다시 실행합니다.

## 비밀값

API 키와 비밀번호는 커밋하지 않습니다. 새 환경변수를 추가하면 값 없이 `.env.example`에 항목을 추가하고, `apps/api/src/env.ts`에 검증을 추가합니다.

`EXPO_PUBLIC_`으로 시작하는 값은 앱 번들에 포함되어 누구나 볼 수 있으므로 비밀값에 사용하지 않습니다.
