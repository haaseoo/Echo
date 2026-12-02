# DB 스키마

PostgreSQL 18 + PostGIS 3.6. 정의는 `apps/api/src/db/schema.ts`, 마이그레이션은 `apps/api/drizzle/`에 있습니다. 관계도는 [ERD](erd.md)를 봅니다.

공통 규칙:

- 기본 키는 UUID v7(`uuidv7()`), 시간은 `timestamptz`(UTC)
- 원본 좌표·공간 컬럼을 두지 않음. `apps/api/src/privacy.test.ts`가 모든 앱 테이블의 컬럼 이름과 타입을 검사함
- 시간 값은 DB 기본값이 아니라 앱의 시계로 넣음 (만료 테스트에서 시간을 제어하기 위해)

## 1단계 테이블

### `users`

| 컬럼                     | 타입               | 설명                                     |
| ------------------------ | ------------------ | ---------------------------------------- |
| `id`                     | uuid PK            | 내부 사용자 ID. 공개 API에 노출하지 않음 |
| `created_at`             | timestamptz        | 가입 시각                                |
| `withdrawn_at`           | timestamptz null   | 탈퇴 시각. 값이 있으면 모든 인증 거절    |
| `last_memo_submitted_at` | timestamptz null   | 메모 생성 간격(60초) 검사                |
| `notify_replies`         | boolean, 기본 true | 답장 알림 설정 (3단계에서 사용)          |

### `social_accounts`

`(provider, provider_user_id)` 유일. 사용자 삭제 시 함께 삭제. 이름·이메일·프로필 컬럼 없음.

### `auth_sessions`

리프레시 토큰 세션. `token_hash`(SHA-256) 유일. 로그아웃·교체·탈퇴 시 `revoked_at` 기록. 만료된 행은 정리 작업이 삭제.

### `memos`

판정이 `publish`인 공개 메모만 저장합니다. 메모 ID가 곧 스레드 ID입니다.

| 컬럼            | 타입             | 설명                                                |
| --------------- | ---------------- | --------------------------------------------------- |
| `author_id`     | uuid FK          | 작성자. 공개 응답에는 넣지 않고 `isMine`으로만 표시 |
| `grid_id`       | text null        | 100m 격자 ID. 만료 후 정리 작업이 null로 바꿈       |
| `body`          | text             | 1~100자                                             |
| `scrap_allowed` | boolean          | 스크랩 허용                                         |
| `published_at`  | timestamptz      | 승인되어 최초 공개된 시각. 공개 시간 계산 기준      |
| `expires_at`    | timestamptz      | 공개 만료 시각. 모든 조회에서 직접 검사             |
| `edited_at`     | timestamptz null | 마지막 수정 시각                                    |
| `hidden_at`     | timestamptz null | 신고 누적 등으로 비공개된 시각 (2단계)              |
| `question_id`   | uuid FK null     | 물음표 핀 질문에 답한 메모. 질문 삭제 시 null       |

인덱스: `(grid_id, expires_at)`, `author_id`, `expires_at`

### `place_questions`

물음표 핀(운영자 질문). 격자당 하나(`grid_id` 유일), 운영자가 지울 때까지 유지합니다. 좌표는 저장하지 않습니다. `review_queue.question_id`도 같은 질문을 가리킵니다.

| 컬럼         | 타입        | 설명                           |
| ------------ | ----------- | ------------------------------ |
| `grid_id`    | text        | 100m 격자 ID                   |
| `place_name` | text        | 장소 이름 (예: 학생식당)       |
| `body`       | text        | 질문 (예: 오늘의 추천 학식은?) |
| `created_at` | timestamptz | 등록·수정 시각                 |

### `thread_participants`

스레드별 익명 닉네임. PK `(memo_id, user_id)`, `(memo_id, nickname)` 유일. 원본 작성자는 메모가 공개될 때(`is_author = true`), 다른 사용자는 첫 답장이 공개될 때 등록합니다.

### `replies`

공개된 답장만 저장합니다(보류는 `review_queue`의 `kind = reply`). `parent_reply_id`는 복합 외래 키 `(memo_id, parent_reply_id) → replies(memo_id, id)`로 같은 스레드의 답장만 가리킵니다. 인덱스: `(memo_id, published_at)`, `author_id`. `hidden_at`은 신고 누적용(미사용).

### `archive_items`

개인 보관함. 공개 메모의 복사본(본문, 격자, 공개 날짜)을 저장하고 `source_memo_id`는 원본 삭제 시 null. `(owner_id, kind, source_memo_id)` 유일이라 같은 메모가 `own`과 `scrap`에 함께 있을 수 있음. `own`은 내 메모가 공개될 때 자동 저장(수정이 공개되면 본문도 갱신), `scrap`은 사용자가 직접 보관(내 메모 포함). 스크랩 카드에 쓰는 `author_nickname`(원본 작성자 스레드 닉네임, 내 메모면 null), `mine`, 질문에 답한 메모의 `place_name`을 함께 저장. 사진은 이후 추가. 탈퇴 시 즉시 삭제.

### `reactions`

PK `(memo_id, user_id, kind)`로 한 사람이 종류마다 1개씩, 세 종류까지 남길 수 있음. `kind`는 `hug_heart`·`paw`·`rose`.

### `memo_requests`

`Idempotency-Key` 기록. PK `(user_id, request_key)`. 처리 중에는 `outcome`이 null이고, 끝나면 응답을 저장해 재요청에 그대로 돌려줍니다. 하루 뒤 삭제.

### `review_queue`

보류된 메모와 수정본의 비공개 검토함. 일반 사용자 API로 조회하지 않고, 예외로 작성자 본인의 아카이브 목록에만 검토 중인 새 메모(`kind = memo`)의 본문을 보여 줍니다(검토 사유는 주지 않음). 수정본(`memo_edit`)은 본문을 주지 않고, 그 메모의 마지막 공개 수정 이후에 쌓인 미처리 수정본이 있으면 원래 메모 항목에 `editInReview`만 표시합니다. 운영자 처리 결과는 `resolved_at`, `resolution`에 기록합니다. `resolution`은 `approved`(승인해 공개), `rejected`(반려), `stale`(원본 만료·작성자 탈퇴로 공개하지 않고 닫음), `superseded`(더 새 수정본으로 대체) 중 하나입니다. 처리는 `pnpm review` 명령어로 합니다(`apps/api/src/review/service.ts`).

### `moderation_logs`

판정 이력. 사용자 ID·본문 없음. `subject`, `verdict`, `categories`, `stage`(rule·ai·error), `model`만 저장. 30일 뒤 삭제.

### `notifications`

알림 기록. 사용자 알림은 `recipient_id`, 운영자 알림은 `audience = operator`이고 `recipient_id`가 null입니다.

| `type`                   | 대상                  | `payload`                         |
| ------------------------ | --------------------- | --------------------------------- |
| `memo_edit_held`         | 작성자                | `{}`                              |
| `memo_edit_held`         | 운영자                | `{ reviewId }`                    |
| `memo_emergency_blocked` | 작성자                | `{ categories }`                  |
| `memo_emergency_blocked` | 운영자                | `{ categories, moderationLogId }` |
| `reply_published`        | 원본·대상 답장 작성자 | `{ replyId }`                     |

본문은 저장하지 않습니다.

## 정리 작업

`apps/api/src/jobs/cleanup.ts`. 서버 시작 시 한 번, 이후 10분마다 실행합니다. 공개 접근 차단은 이 작업과 무관하게 조회 시 만료 시각으로 판단합니다.

| 대상                | 시점                 | 동작                                     |
| ------------------- | -------------------- | ---------------------------------------- |
| 공개 메모 격자 연결 | 만료 즉시            | `grid_id = null`                         |
| 답장·반응           | 원본 만료 즉시       | 삭제. 보관함에 보존하지 않음             |
| 공개 메모 행        | 만료 7일 뒤 (임시값) | 삭제. 스레드 참여자 등 연관 행 함께 삭제 |
| 판정 이력           | 30일 뒤              | 삭제                                     |
| 중복 요청 기록      | 1일 뒤               | 삭제                                     |
| 리프레시 세션       | 만료 후              | 삭제                                     |
| 탈퇴 사용자         | 탈퇴 30일 뒤         | 사용자 행 삭제                           |

## 탈퇴 시 삭제 범위

| 데이터           | 탈퇴 즉시                             | 30일 뒤 (사용자 행 삭제)                          |
| ---------------- | ------------------------------------- | ------------------------------------------------- |
| 인증             | 모든 세션 폐기, 액세스 토큰 거절      | 세션 행 삭제                                      |
| 소셜 계정 연결   | 유지 (30일 안에 재로그인하면 복구)    | 삭제                                              |
| 공개 중인 메모   | 만료까지 유지, 닉네임 "탈퇴한 사용자" | 이미 만료·삭제됨 (최대 72시간 + 7일)              |
| 스레드 참여 기록 | 유지                                  | 삭제                                              |
| 보류 검토함 항목 | 유지 (운영자 검토 대상)               | 삭제                                              |
| 사용자 알림      | 유지                                  | 삭제. 운영자 알림의 메모 연결은 메모 삭제 시 null |
| 판정 이력        | 사용자 ID가 없어 연결되지 않음        | 30일 보관 규칙대로 삭제                           |
| 개인 보관함      | 즉시 삭제                             | —                                                 |

## 2·3단계 테이블 설계안

[ERD](erd.md)의 2·3단계 다이어그램을 기준으로, 구현할 때 이 문서에 컬럼과 제약을 추가합니다. 미리 정한 제약:

- `reports`는 `(reporter_id, 대상)` 유일로 중복 신고 방지. 서로 다른 신고자 5명이면 `memos.hidden_at` 기록
- `archive_items.source_memo_id`는 `on delete set null`. 공개 메모가 지워져도 보관 항목은 남음
- `image_assets`는 공개 메모나 보관 항목 중 하나라도 참조하면 S3 파일을 지우지 않음
