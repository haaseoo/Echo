# Echo

> Leave a trace. Find an echo.

장소에 짧은 메모를 남기고 타인과 경험을 나누는 위치 기반 익명·휘발 메모 앱입니다. 사과나무 팀의 종합설계 프로젝트입니다.

## 구성

| 경로              | 내용                                           |
| ----------------- | ---------------------------------------------- |
| `apps/mobile`     | React Native 앱 (Expo Dev Client, Expo Router) |
| `apps/api`        | Express API 서버, Drizzle 마이그레이션         |
| `packages/shared` | 앱과 서버가 함께 쓰는 상수와 zod 스키마        |
| `docs`            | 정책 결정, 아키텍처, API 명세, 설치 절차       |

## 빠른 시작

처음이라면 [설치 절차](docs/setup.md)를 먼저 따릅니다.

```sh
pnpm install
cp .env.example .env   # JWT_SECRET 입력
pnpm db:up && pnpm db:migrate
pnpm dev:api      # http://localhost:4000/health
pnpm dev:mobile   # 다른 터미널에서 실행
```

## 명령어

| 명령                           | 설명                                |
| ------------------------------ | ----------------------------------- |
| `pnpm dev:api`                 | API 서버 실행 (변경 시 자동 재시작) |
| `pnpm dev:mobile`              | Expo 번들러 실행                    |
| `pnpm android` / `pnpm ios`    | 개발 빌드 생성 및 설치              |
| `pnpm db:up` / `pnpm db:down`  | 로컬 DB 시작·중지                   |
| `pnpm db:generate`             | 스키마 변경으로 마이그레이션 생성   |
| `pnpm db:migrate`              | 마이그레이션 적용                   |
| `pnpm lint` / `pnpm typecheck` | 정적 검사                           |
| `pnpm test`                    | 테스트 실행                         |
| `pnpm format`                  | 코드 포맷 적용                      |

## 문서

- [MVP 정책 결정](docs/decisions/mvp-policies.md): 서비스 규칙과 단계별 구현 상태 (구현 기준)
- [ERD](docs/architecture/erd.md), [DB 스키마](docs/architecture/database-schema.md), [API 명세](docs/api/openapi.yaml)
- [제품 기준 문서](docs/product-baseline.md): 1·2차 설계 배경 자료
- [기여 가이드](CONTRIBUTING.md): 브랜치, 커밋, 리뷰 규칙
