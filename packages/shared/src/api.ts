import { z } from 'zod';

import { REACTION_KINDS } from './constants';

/**
 * /api/v1 공통 계약입니다. 필드는 camelCase, 시간은 UTC ISO 8601 문자열입니다.
 * 성공: `{ data: ... }`, 실패: `{ error: { code, message } }`
 */

export const API_PREFIX = '/api/v1';

export const errorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  /** 액세스 토큰 만료. 리프레시 토큰으로 다시 발급받습니다. */
  'TOKEN_EXPIRED',
  'FORBIDDEN',
  'NOT_FOUND',
  'OAUTH_FAILED',
  'LOCATION_ACCURACY_LOW',
  'LOCATION_UNSUPPORTED',
  'LOCATION_OUT_OF_RANGE',
  'MEMO_TOO_LONG',
  'MEMO_EMPTY',
  /** 내가 공개 중인 메모와 본문이 같음 (도배 방지) */
  'MEMO_DUPLICATE',
  'IMAGE_UNSUPPORTED',
  'RATE_LIMITED',
  'MODERATION_BLOCKED',
  'EDIT_WINDOW_CLOSED',
  'MEMO_NOT_FOUND',
  'MEMO_GONE',
  'REQUEST_IN_PROGRESS',
  /** 답장 대상이 같은 스레드의 공개 답장이 아님 */
  'REPLY_NOT_FOUND',
  'DUPLICATE_REPORT',
  'SCRAP_NOT_ALLOWED',
  /** 답하려는 물음표 핀 질문이 없음 (운영자가 지움) */
  'QUESTION_NOT_FOUND',
  'INTERNAL',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorResponseSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    retryAfterSeconds: z.number().int().optional(),
    categories: z.array(z.string()).optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;

/** 차단 판정 범주 */
export const moderationCategorySchema = z.enum([
  'personal_info',
  'harassment',
  'profanity',
  'hate_threat',
  'illegal',
  'spam',
]);
export type ModerationCategory = z.infer<typeof moderationCategorySchema>;

/**
 * 위치는 항상 POST 본문으로만 보냅니다. URL과 쿼리스트링에 넣지 않습니다.
 * accuracy는 기기가 보고한 수평 오차(미터)입니다.
 */
export const locationInputSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative(),
});
export type LocationInput = z.infer<typeof locationInputSchema>;

export const latLngSchema = z.object({ latitude: z.number(), longitude: z.number() });

// ---- 인증 ----

export const socialProviderSchema = z.enum(['kakao', 'naver']);
export type SocialProvider = z.infer<typeof socialProviderSchema>;

/** 계정에 연결된 로그인 수단. dev는 개발 환경 전용 로그인입니다 (운영 서버에서는 켤 수 없음). */
export const accountProviderSchema = z.enum(['kakao', 'naver', 'dev']);
export type AccountProvider = z.infer<typeof accountProviderSchema>;

/** 개발용 로그인. 같은 이름이면 같은 개발 계정으로 로그인합니다. */
export const devLoginRequestSchema = z.object({
  name: z.string().regex(/^[a-z0-9-]{1,32}$/),
});

/** 앱이 카카오·네이버 SDK로 받은 액세스 토큰을 서버에 보내면, 서버가 검증 후 Echo 토큰을 발급합니다. */
export const socialLoginRequestSchema = z.object({ accessToken: z.string().min(1) });
export const refreshRequestSchema = z.object({ refreshToken: z.string().min(1) });

export const authTokensSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAt: z.iso.datetime(),
  refreshToken: z.string(),
  refreshTokenExpiresAt: z.iso.datetime(),
  /** 탈퇴 유예 기간에 다시 로그인해 계정이 복구되었는지 */
  restored: z.boolean(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

export const meSchema = z.object({
  providers: z.array(accountProviderSchema),
  createdAt: z.iso.datetime(),
  notifyReplies: z.boolean(),
});
export type Me = z.infer<typeof meSchema>;

// ---- 메모 ----

export const createMemoRequestSchema = z.object({
  body: z.string(),
  scrapAllowed: z.boolean().default(true),
  location: locationInputSchema,
  /** 물음표 핀 질문에 답하는 메모면 질문 ID. 질문이 있는 격자 안에서만 답할 수 있습니다. */
  questionId: z.uuid().optional(),
});
export type CreateMemoRequest = z.input<typeof createMemoRequestSchema>;

export const updateMemoRequestSchema = z
  .object({ body: z.string().optional(), scrapAllowed: z.boolean().optional() })
  .refine((value) => value.body !== undefined || value.scrapAllowed !== undefined, {
    message: '수정할 항목이 없습니다.',
  });
export type UpdateMemoRequest = z.infer<typeof updateMemoRequestSchema>;

export const locationRequestSchema = z.object({ location: locationInputSchema });

/** 격자 ID도 위치 정보이므로 URL이 아니라 본문으로 받습니다 (요청 로그에 경로가 남음). */
export const memoListRequestSchema = z.object({
  gridId: z.string(),
  location: locationInputSchema,
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

export const memoSchema = z.object({
  id: z.string(),
  body: z.string(),
  /** 스레드 안에서만 쓰는 익명 닉네임. 탈퇴한 작성자는 "탈퇴한 사용자" */
  nickname: z.string(),
  isMine: z.boolean(),
  scrapAllowed: z.boolean(),
  edited: z.boolean(),
  /** 공개되는 작성 시각은 날짜만 표기합니다 (한국 시간, YYYY-MM-DD). */
  createdDate: z.iso.date(),
  /** 공개 만료 시각 */
  expiresAt: z.iso.datetime(),
  gridId: z.string(),
  /** 물음표 핀 질문에 답한 메모면 그 질문. 질문이 지워졌으면 null */
  question: z.object({ id: z.string(), placeName: z.string(), body: z.string() }).nullable(),
});
export type Memo = z.infer<typeof memoSchema>;

export const memoPageSchema = z.object({
  items: z.array(memoSchema),
  nextCursor: z.string().nullable(),
  /**
   * 칸 메모 목록의 첫 페이지에만: 답장+반응 수 합이 가장 큰 메모 (FEATURED_MEMO_MIN_ENGAGEMENT 이상).
   * 앱이 맨 위에 올리고 items에서는 같은 메모를 뺍니다. 없거나 다음 페이지면 null.
   */
  featured: memoSchema.nullable(),
});
export type MemoPage = z.infer<typeof memoPageSchema>;

/** 작성·수정 결과. 보류와 오류는 held, 차단은 MODERATION_BLOCKED 오류로 응답합니다. */
export const memoWriteResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('published'), memo: memoSchema }),
  z.object({ status: z.literal('held') }),
]);
export type MemoWriteResult = z.infer<typeof memoWriteResultSchema>;

// ---- 답장·반응 ----

export const reactionKindSchema = z.enum(REACTION_KINDS);
export type ReactionKind = z.infer<typeof reactionKindSchema>;

/** 종류별 개수와 내가 누른 반응 목록. 누가 눌렀는지는 공개하지 않습니다. */
export const reactionSummarySchema = z.object({
  counts: z.object({ hug_heart: z.number().int(), paw: z.number().int(), rose: z.number().int() }),
  mine: z.array(reactionKindSchema),
});
export type ReactionSummary = z.infer<typeof reactionSummarySchema>;

/**
 * 스레드 안의 답장. 들여쓰기 없이 시간순으로 보여 주고, 답장의 답장은 대상 요약(parent)으로 표시합니다.
 * 닉네임은 스레드 안에서만 쓰며, 원본 작성자는 isAuthor로 "작성자"를 표시합니다.
 */
export const replySchema = z.object({
  id: z.string(),
  body: z.string(),
  nickname: z.string(),
  isMine: z.boolean(),
  isAuthor: z.boolean(),
  parent: z.object({ id: z.string(), nickname: z.string(), excerpt: z.string() }).nullable(),
  /** 날짜만 표기합니다 (한국 시간, YYYY-MM-DD). */
  createdDate: z.iso.date(),
});
export type Reply = z.infer<typeof replySchema>;

export const replyPageSchema = z.object({
  items: z.array(replySchema),
  nextCursor: z.string().nullable(),
});
export type ReplyPage = z.infer<typeof replyPageSchema>;

/**
 * 상세·답장 요청의 위치. 처음에는 같은 격자 안에서 위치 인증이 필요하고,
 * 이미 답장이 공개된 참여자는 장소를 벗어나도(알림에서 재진입) 위치 없이 접근할 수 있습니다.
 */
export const threadRequestSchema = z.object({ location: locationInputSchema.optional() });

export const replyListRequestSchema = threadRequestSchema.extend({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

export const createReplyRequestSchema = threadRequestSchema.extend({
  body: z.string(),
  /** 답장의 답장이면 대상 답장 ID. 같은 스레드의 답장만 가리킬 수 있습니다. */
  parentReplyId: z.uuid().optional(),
});
export type CreateReplyRequest = z.infer<typeof createReplyRequestSchema>;

/** 반응은 종류마다 따로 켜고 끕니다. active가 false면 그 종류의 내 반응을 취소합니다. */
export const setReactionRequestSchema = threadRequestSchema.extend({
  kind: reactionKindSchema,
  active: z.boolean(),
});

/** 상세 화면: 메모, 반응, 답장 미리보기(앞에서부터 REPLY_PREVIEW_COUNT개)와 전체 답장 수 */
export const memoThreadSchema = z.object({
  memo: memoSchema,
  reactions: reactionSummarySchema,
  replies: replyPageSchema,
  replyCount: z.number().int(),
  /** 내 아카이브에 스크랩했는지 (개수는 공개하지 않습니다) */
  scrapped: z.boolean(),
});

export const scrapResultSchema = z.object({ scrapped: z.boolean() });
export type ScrapResult = z.infer<typeof scrapResultSchema>;
export type MemoThread = z.infer<typeof memoThreadSchema>;

/** 답장 작성 결과. 공개되면 늘어난 공개 만료 시각을 함께 줍니다. */
export const replyWriteResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('published'), reply: replySchema, expiresAt: z.iso.datetime() }),
  z.object({ status: z.literal('held') }),
]);
export type ReplyWriteResult = z.infer<typeof replyWriteResultSchema>;

export const nearbyCellSchema = z.object({
  gridId: z.string(),
  center: latLngSchema,
  count: z.number().int().positive(),
  /** 사용자가 이 격자 안에 있어 본문을 열람할 수 있는지 */
  accessible: z.boolean(),
});

/** 물음표 핀 카드에 미리 보여 주는 답 메모. 상세로 들어가지 않으므로 본문·닉네임·날짜만 줍니다. */
export const questionAnswerPreviewSchema = z.object({
  id: z.string(),
  nickname: z.string(),
  body: z.string(),
  /** 날짜만 표기합니다 (한국 시간, YYYY-MM-DD). */
  createdDate: z.iso.date(),
});
export type QuestionAnswerPreview = z.infer<typeof questionAnswerPreviewSchema>;

/** 물음표 핀: 운영자가 장소마다 써 둔 질문. 사용자 메모와 구분해 표시합니다. */
export const nearbyQuestionSchema = z.object({
  id: z.string(),
  gridId: z.string(),
  center: latLngSchema,
  placeName: z.string(),
  body: z.string(),
  /** 사용자가 이 격자 안에 있어 답할 수 있는지 */
  accessible: z.boolean(),
  /** 공개 중인 답 메모 수 */
  answerCount: z.number().int().nonnegative(),
  /** 최신 답 메모 PROVISIONAL.QUESTION_ANSWER_PREVIEW_COUNT개. 거리와 관계없이 줍니다. */
  answers: z.array(questionAnswerPreviewSchema),
});
export type NearbyQuestion = z.infer<typeof nearbyQuestionSchema>;

export const nearbyResponseSchema = z.object({
  currentGridId: z.string(),
  cells: z.array(nearbyCellSchema),
  questions: z.array(nearbyQuestionSchema),
});
export type NearbyResponse = z.infer<typeof nearbyResponseSchema>;

// ---- 개인 보관함 (아카이브) ----

/** 시·도. 아카이브 전국 지도의 지역과 같은 값입니다. */
export const ARCHIVE_REGIONS = [
  'seoul',
  'busan',
  'daegu',
  'incheon',
  'gwangju',
  'daejeon',
  'ulsan',
  'sejong',
  'gyeonggi',
  'gangwon',
  'chungbuk',
  'chungnam',
  'jeonbuk',
  'jeonnam',
  'gyeongbuk',
  'gyeongnam',
  'jeju',
] as const;
export const archiveRegionSchema = z.enum(ARCHIVE_REGIONS);
export type ArchiveRegion = z.infer<typeof archiveRegionSchema>;

export const archiveKindSchema = z.enum(['own', 'scrap']);
export type ArchiveKind = z.infer<typeof archiveKindSchema>;

/** 보관함 목록 요청 (쿼리스트링). 위치 정보는 받지 않습니다. */
export const archiveListQuerySchema = z.object({
  kind: archiveKindSchema,
  cursor: z.string().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ArchiveListQuery = z.infer<typeof archiveListQuerySchema>;

/**
 * 보관함 항목. 내 메모(own)는 공개되면 자동으로, 스크랩(scrap)은 직접 보관한 복사본입니다.
 * 정확한 작성 시각은 주지 않고 날짜만 줍니다.
 */
export const archiveItemSchema = z.object({
  id: z.string(),
  kind: archiveKindSchema,
  /** 원본 메모가 아직 공개 중이면 그 ID (상세 화면으로 이동). 공개가 끝났거나 지워졌으면 null */
  memoId: z.string().nullable(),
  body: z.string(),
  /** 장소 이름. 지금은 질문의 장소 이름이나 구 이름이며, 찾지 못하면 null */
  placeName: z.string().nullable(),
  region: archiveRegionSchema.nullable(),
  /** 원본 메모 공개 날짜 (한국 시간, YYYY-MM-DD). 검토 중이면 작성 날짜 */
  date: z.iso.date(),
  /** review: 검토 중(작성자 본인에게만), live: 공개 중, ended: 공개 종료 */
  status: z.enum(['review', 'live', 'ended']),
  /** 공개 중일 때만 */
  expiresAt: z.iso.datetime().nullable(),
  replyCount: z.number().int().nonnegative().nullable(),
  reactionCount: z.number().int().nonnegative().nullable(),
  /** 스크랩: 원본 작성자의 스레드 닉네임. 내 메모를 스크랩했거나 알 수 없으면 null */
  authorNickname: z.string().nullable(),
  /** 스크랩한 메모가 내 메모인지 */
  mine: z.boolean(),
  /**
   * 공개 중인 내 메모의 수정본이 검토 중인지 (작성자 본인에게만). 검토가 끝날 때까지
   * 원래 내용이 공개되므로 body는 원래 내용입니다. 수정본 본문과 검토 사유는 주지 않습니다.
   */
  editInReview: z.boolean(),
});
export type ArchiveItem = z.infer<typeof archiveItemSchema>;

export const archivePageSchema = z.object({
  items: z.array(archiveItemSchema),
  nextCursor: z.string().nullable(),
});
export type ArchivePage = z.infer<typeof archivePageSchema>;
