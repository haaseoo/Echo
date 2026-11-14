# ERD

전체 서비스 기준 설계입니다. **1단계 테이블은 마이그레이션 `0001_core_tables`로 구현**했고, 2·3단계 테이블은 설계안입니다. 컬럼 상세와 삭제 정책은 [DB 스키마](database-schema.md)에 있습니다.

원칙:

- 원본 좌표 컬럼이 어느 테이블에도 없습니다. 위치는 100m 격자 ID(`grid_id`)로만 저장합니다.
- 공개 데이터(메모·답장·반응)와 개인 보관 데이터(보관 항목)를 분리합니다. 공개 메모를 지워도 보관 항목은 남습니다.
- 판정 이력에는 사용자 ID와 본문을 두지 않습니다.

## 1단계 (구현)

```mermaid
erDiagram
  users ||--o{ social_accounts : "로그인 수단"
  users ||--o{ auth_sessions : "리프레시 세션"
  users ||--o{ memos : "작성"
  users ||--o{ thread_participants : "참여"
  memos ||--o{ thread_participants : "스레드 닉네임"
  users ||--o{ memo_requests : "중복 요청 기록"
  users ||--o{ review_queue : "보류 제출"
  memos |o--o{ review_queue : "보류된 수정본"
  users |o--o{ notifications : "받는 사람"
  memos |o--o{ notifications : "관련 메모"

  users {
    uuid id PK "uuidv7"
    timestamptz created_at
    timestamptz withdrawn_at "탈퇴 시각"
    timestamptz last_memo_submitted_at "60초 간격"
    boolean notify_replies
  }
  social_accounts {
    uuid id PK
    uuid user_id FK
    enum provider "kakao | naver"
    text provider_user_id "provider와 함께 유일"
  }
  auth_sessions {
    uuid id PK
    uuid user_id FK
    text token_hash "SHA-256, 유일"
    timestamptz expires_at
    timestamptz revoked_at
  }
  memos {
    uuid id PK "스레드 ID"
    uuid author_id FK
    text grid_id "만료 후 null"
    text body
    boolean scrap_allowed
    timestamptz published_at "승인 시각"
    timestamptz expires_at
    timestamptz edited_at
    timestamptz hidden_at "신고 비공개 (2단계)"
  }
  thread_participants {
    uuid memo_id PK, FK
    uuid user_id PK, FK
    text nickname "memo_id와 함께 유일"
    boolean is_author
  }
  memo_requests {
    uuid user_id PK, FK
    uuid request_key PK "Idempotency-Key"
    jsonb outcome "처리 중이면 null"
  }
  review_queue {
    uuid id PK
    enum kind "memo | memo_edit"
    uuid author_id FK
    uuid memo_id FK "수정본이면 원본"
    text grid_id
    text body
    text[] categories
  }
  moderation_logs {
    uuid id PK
    enum subject "memo | memo_edit"
    enum verdict
    text[] categories
    enum stage "rule | ai | error"
    text model
  }
  notifications {
    uuid id PK
    enum audience "user | operator"
    uuid recipient_id FK
    text type
    uuid memo_id FK
    jsonb payload
  }
```

## 2단계 (설계안)

```mermaid
erDiagram
  memos ||--o{ replies : "답장"
  replies |o--o{ replies : "parent_reply_id"
  memos ||--o{ reactions : "반응"
  users ||--o{ reactions : ""
  users ||--o{ reports : "신고자"
  memos |o--o{ reports : "대상 메모"
  replies |o--o{ reports : "대상 답장"
  memos ||--o{ thread_mutes : "스레드"
  users ||--o{ thread_mutes : "뮤트한 사람 / 뮤트된 사람"
  users ||--o{ sanctions : "제재"
  moderation_logs ||--o| moderation_evidence : "긴급차단 증거"

  replies {
    uuid id PK
    uuid memo_id FK "스레드"
    uuid parent_reply_id FK "같은 스레드만"
    uuid author_id FK
    text body "100자"
    timestamptz published_at
    timestamptz hidden_at
  }
  reactions {
    uuid memo_id PK, FK
    uuid user_id PK, FK
    enum kind PK "hug_heart | paw | rose"
  }
  reports {
    uuid id PK
    uuid reporter_id FK
    uuid memo_id FK
    uuid reply_id FK
    text reason
    text status
  }
  thread_mutes {
    uuid memo_id PK, FK
    uuid user_id PK, FK "뮤트한 사람"
    uuid muted_user_id PK, FK
  }
  sanctions {
    uuid id PK
    uuid user_id FK
    text level
    timestamptz ends_at
  }
  moderation_evidence {
    uuid id PK
    uuid moderation_log_id FK
    text body "접근 제한, 보관 기간 별도"
  }
```

## 3단계 (설계안)

```mermaid
erDiagram
  users ||--o{ archive_items : "보관"
  memos |o--o{ archive_items : "원본 (삭제 시 null)"
  users ||--o{ image_assets : "업로드"
  memos |o--o| image_assets : "첨부"
  archive_items |o--o| image_assets : "보관된 사진"
  question_pins ||--o{ memos : "질문에 대한 메모"

  archive_items {
    uuid id PK
    uuid owner_id FK
    enum kind "own | scrap"
    uuid source_memo_id FK "on delete set null"
    text body "복사본"
    uuid image_asset_id FK
    text grid_id "대략적 위치"
    text author_nickname "스크랩 원본 작성자"
    boolean mine
    text place_name "질문 장소 이름"
    date memo_date "날짜만"
    timestamptz archived_at
  }
  image_assets {
    uuid id PK
    uuid owner_id FK
    text storage_key "S3"
    text mime_type "png | jpeg"
    int bytes
    enum review_status
  }
  question_pins {
    uuid id PK
    text grid_id
    text question
    boolean active
  }
```

사진(`image_assets`)은 메모 작성 기능이므로 일정상 1단계에 속하지만, S3 설정과 이미지 검토가 필요해 아직 마이그레이션에 넣지 않았습니다.
