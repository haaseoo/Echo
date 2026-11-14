import { REACTION_KINDS } from '@echo/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * 1단계 테이블과 2단계 답장·반응 테이블입니다. 전체 설계는 docs/architecture/database-schema.md에 있습니다.
 *
 * 위치 규칙: 원본 좌표 컬럼(lat, lng, geometry 등)을 두지 않습니다. 메모에는 격자 ID만 저장합니다.
 * 시간은 모두 timestamptz(UTC)이며, 앱의 시계(now)로 값을 넣어 테스트에서 시간을 제어합니다.
 */

const id = () =>
  uuid('id')
    .primaryKey()
    .default(sql`uuidv7()`);
const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** dev는 개발 환경 전용 로그인입니다. 실제 카카오 계정과 섞이지 않도록 따로 둡니다. */
export const socialProvider = pgEnum('social_provider', ['kakao', 'naver', 'dev']);
export const moderationVerdict = pgEnum('moderation_verdict', [
  'publish',
  'hold',
  'block',
  'emergency_block',
]);
/** dev_skip: 개발 환경에서 AI 키 없이 AI 단계를 건너뛴 경우 (DEV_AUTO_PUBLISH) */
export const moderationStage = pgEnum('moderation_stage', ['rule', 'ai', 'error', 'dev_skip']);
export const moderationSubject = pgEnum('moderation_subject', ['memo', 'memo_edit', 'reply']);
export const reviewKind = pgEnum('review_kind', ['memo', 'memo_edit', 'reply']);
export const reactionKind = pgEnum('reaction_kind', REACTION_KINDS);
export const archiveKind = pgEnum('archive_kind', ['own', 'scrap']);
export const notificationAudience = pgEnum('notification_audience', ['user', 'operator']);

// ---- 사용자·인증 ----

export const users = pgTable('users', {
  id: id(),
  createdAt: timestamptz('created_at').notNull(),
  /** 탈퇴 시각. 값이 있으면 인증을 거절하고, 30일 뒤 정리 작업이 행을 삭제합니다. */
  withdrawnAt: timestamptz('withdrawn_at'),
  /** 메모 생성 간격(60초) 검사용 */
  lastMemoSubmittedAt: timestamptz('last_memo_submitted_at'),
  notifyReplies: boolean('notify_replies').notNull().default(true),
});

export const socialAccounts = pgTable(
  'social_accounts',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: socialProvider('provider').notNull(),
    /** 제공자별 고유 ID. 이름·이메일·프로필 사진은 저장하지 않습니다. */
    providerUserId: text('provider_user_id').notNull(),
    createdAt: timestamptz('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('social_accounts_provider_user_idx').on(table.provider, table.providerUserId),
    index('social_accounts_user_idx').on(table.userId),
  ],
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 리프레시 토큰의 SHA-256 해시. 원문은 저장하지 않습니다. */
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamptz('expires_at').notNull(),
    revokedAt: timestamptz('revoked_at'),
    createdAt: timestamptz('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('auth_sessions_token_hash_idx').on(table.tokenHash),
    index('auth_sessions_user_idx').on(table.userId),
  ],
);

// ---- 물음표 핀 (운영 콘텐츠) ----

/**
 * 운영자가 장소(격자)마다 미리 써 둔 질문. 사용자는 질문에 메모로 답합니다.
 * 운영자가 지울 때까지 남고, 한 격자에 하나만 둡니다. 좌표는 저장하지 않습니다.
 */
export const placeQuestions = pgTable(
  'place_questions',
  {
    id: id(),
    gridId: text('grid_id').notNull(),
    /** 화면에 보이는 장소 이름 (예: 학생식당) */
    placeName: text('place_name').notNull(),
    body: text('body').notNull(),
    createdAt: timestamptz('created_at').notNull(),
  },
  (table) => [uniqueIndex('place_questions_grid_idx').on(table.gridId)],
);

// ---- 공개 메모 ----

/** 판정이 publish인 메모만 이 테이블에 들어갑니다. 보류 내용은 review_queue에만 있습니다. */
export const memos = pgTable(
  'memos',
  {
    id: id(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 100m 격자 ID. 만료 후 정리 작업이 null로 바꿔 격자 연결을 제거합니다. */
    gridId: text('grid_id'),
    body: text('body').notNull(),
    scrapAllowed: boolean('scrap_allowed').notNull(),
    /** 승인되어 최초 공개된 시각. 공개 시간 계산의 기준입니다. */
    publishedAt: timestamptz('published_at').notNull(),
    expiresAt: timestamptz('expires_at').notNull(),
    editedAt: timestamptz('edited_at'),
    /** 신고 누적 등으로 비공개된 시각 (2단계) */
    hiddenAt: timestamptz('hidden_at'),
    /** 물음표 핀 질문에 답한 메모. 질문이 지워지면 연결만 끊깁니다. */
    questionId: uuid('question_id').references(() => placeQuestions.id, { onDelete: 'set null' }),
  },
  (table) => [
    index('memos_grid_idx').on(table.gridId, table.expiresAt),
    index('memos_author_idx').on(table.authorId),
    index('memos_expires_idx').on(table.expiresAt),
  ],
);

/** 스레드(원본 메모 + 답장)별 익명 닉네임. 스레드 ID는 원본 메모 ID입니다. */
export const threadParticipants = pgTable(
  'thread_participants',
  {
    memoId: uuid('memo_id')
      .notNull()
      .references(() => memos.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    nickname: text('nickname').notNull(),
    isAuthor: boolean('is_author').notNull(),
    joinedAt: timestamptz('joined_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.memoId, table.userId] }),
    uniqueIndex('thread_participants_nickname_idx').on(table.memoId, table.nickname),
  ],
);

/**
 * 답장. 판정이 publish인 답장만 들어갑니다. 답장의 답장은 parent_reply_id로 가리키며,
 * 복합 외래 키로 같은 스레드(memo_id)의 답장만 가리킬 수 있게 합니다.
 * 원본 메모가 만료되면 정리 작업이 삭제합니다 (개인 보관함에 보존하지 않음).
 */
export const replies = pgTable(
  'replies',
  {
    id: id(),
    memoId: uuid('memo_id')
      .notNull()
      .references(() => memos.id, { onDelete: 'cascade' }),
    parentReplyId: uuid('parent_reply_id'),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    publishedAt: timestamptz('published_at').notNull(),
    /** 신고 누적 등으로 비공개된 시각 */
    hiddenAt: timestamptz('hidden_at'),
  },
  (table) => [
    uniqueIndex('replies_memo_id_idx').on(table.memoId, table.id),
    foreignKey({
      name: 'replies_parent_same_thread_fk',
      columns: [table.memoId, table.parentReplyId],
      foreignColumns: [table.memoId, table.id],
    }).onDelete('cascade'),
    index('replies_thread_idx').on(table.memoId, table.publishedAt),
    index('replies_author_idx').on(table.authorId),
  ],
);

/** 반응. 한 사람이 메모별로 종류마다 1개씩, 세 종류까지 남길 수 있습니다 (PK). 원본 메모가 만료되면 정리 작업이 삭제합니다. */
export const reactions = pgTable(
  'reactions',
  {
    memoId: uuid('memo_id')
      .notNull()
      .references(() => memos.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: reactionKind('kind').notNull(),
    createdAt: timestamptz('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.memoId, table.userId, table.kind] })],
);

// ---- 개인 보관함 ----

/**
 * 개인 보관함. 공개 메모와 별도로 복사본을 저장해, 공개가 끝나거나 원본이 지워져도 남습니다.
 * 원본 메모가 지워지면 source_memo_id만 null이 됩니다. 사용자가 지우기 전까지 유지합니다.
 * own은 내 메모가 공개될 때 자동으로, scrap은 사용자가 직접 보관한 메모(내 메모 포함)입니다.
 * 같은 메모가 own과 scrap에 함께 있을 수 있습니다.
 */
export const archiveItems = pgTable(
  'archive_items',
  {
    id: id(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: archiveKind('kind').notNull(),
    sourceMemoId: uuid('source_memo_id').references(() => memos.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    /** 대략적 위치(100m 격자). 원본 좌표는 저장하지 않습니다. */
    gridId: text('grid_id').notNull(),
    /** 원본 작성자의 스레드 닉네임 (스크랩 카드에 표시). 내 메모면 null */
    authorNickname: text('author_nickname'),
    /** 원본이 보관한 사람 자신의 메모인지 */
    mine: boolean('mine').notNull().default(false),
    /** 물음표 질문에 답한 메모면 그 장소 이름. 질문이 지워져도 남깁니다. */
    placeName: text('place_name'),
    /** 원본 메모 공개 날짜 (한국 시간, 날짜만) */
    memoDate: date('memo_date').notNull(),
    archivedAt: timestamptz('archived_at').notNull(),
  },
  (table) => [
    uniqueIndex('archive_items_owner_kind_source_idx').on(
      table.ownerId,
      table.kind,
      table.sourceMemoId,
    ),
    index('archive_items_owner_idx').on(table.ownerId, table.archivedAt),
  ],
);

/** 같은 요청의 중복 처리를 막습니다 (Idempotency-Key). 하루 뒤 정리합니다. */
export const memoRequests = pgTable(
  'memo_requests',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    requestKey: uuid('request_key').notNull(),
    /** 처리가 끝나면 응답을 저장해 같은 키의 재요청에 그대로 돌려줍니다. 처리 중이면 null */
    outcome: jsonb('outcome'),
    createdAt: timestamptz('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.requestKey] })],
);

// ---- 검토 ----

/** 보류된 메모·수정본의 비공개 검토함. 일반 사용자 API로는 조회하지 않습니다. */
export const reviewQueue = pgTable(
  'review_queue',
  {
    id: id(),
    kind: reviewKind('kind').notNull(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 수정본·답장이면 원본 메모 ID */
    memoId: uuid('memo_id').references(() => memos.id, { onDelete: 'cascade' }),
    /** 답장의 답장이면 대상 답장 ID */
    parentReplyId: uuid('parent_reply_id').references(() => replies.id, { onDelete: 'cascade' }),
    gridId: text('grid_id').notNull(),
    body: text('body').notNull(),
    scrapAllowed: boolean('scrap_allowed').notNull(),
    /** 물음표 핀 질문에 답한 메모 */
    questionId: uuid('question_id').references(() => placeQuestions.id, { onDelete: 'set null' }),
    categories: text('categories').array().notNull(),
    stage: moderationStage('stage').notNull(),
    createdAt: timestamptz('created_at').notNull(),
    resolvedAt: timestamptz('resolved_at'),
    resolution: text('resolution'),
  },
  (table) => [index('review_queue_open_idx').on(table.resolvedAt, table.createdAt)],
);

/**
 * 판정 이력. 사용자 ID와 본문을 두지 않습니다. 30일 뒤 정리합니다.
 * 긴급차단 증거 보존은 2단계에서 별도 테이블로 추가합니다.
 */
export const moderationLogs = pgTable(
  'moderation_logs',
  {
    id: id(),
    subject: moderationSubject('subject').notNull(),
    verdict: moderationVerdict('verdict').notNull(),
    categories: text('categories').array().notNull(),
    stage: moderationStage('stage').notNull(),
    model: text('model'),
    createdAt: timestamptz('created_at').notNull(),
  },
  (table) => [index('moderation_logs_created_idx').on(table.createdAt)],
);

// ---- 알림 ----

/**
 * 알림 기록. 1단계는 저장만 하고, 화면과 푸시 발송은 3단계에서 붙입니다.
 * 운영자 알림은 recipient_id 없이 audience = operator로 저장합니다.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    audience: notificationAudience('audience').notNull(),
    recipientId: uuid('recipient_id').references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    memoId: uuid('memo_id').references(() => memos.id, { onDelete: 'set null' }),
    payload: jsonb('payload').notNull().default({}),
    createdAt: timestamptz('created_at').notNull(),
    readAt: timestamptz('read_at'),
  },
  (table) => [
    index('notifications_recipient_idx').on(table.recipientId, table.createdAt),
    index('notifications_operator_idx').on(table.audience, table.readAt),
  ],
);
