import {
  cellCenter,
  cellsAround,
  countCharacters,
  displayDate,
  FEATURED_MEMO_MIN_ENGAGEMENT,
  initialExpiry,
  MEMO_CREATE_INTERVAL_SECONDS,
  MEMO_EDIT_WINDOW_MINUTES,
  MEMO_MAX_LENGTH,
  normalizeBody,
  parseGridId,
  PROVISIONAL,
  type CreateMemoRequest,
  type LocationInput,
  type Memo,
  type MemoPage,
  type ModerationCategory,
  type NearbyResponse,
  type QuestionAnswerPreview,
  type UpdateMemoRequest,
} from '@echo/shared';
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import type { Database } from '../db';
import {
  archiveItems,
  memoRequests,
  memos,
  moderationLogs,
  notifications,
  placeQuestions,
  reactions,
  replies,
  reviewQueue,
  threadParticipants,
  users,
} from '../db/schema';
import { ApiError } from '../http/errors';
import type { ModerationOutcome, ModerationPipeline } from '../moderation/pipeline';
import { assertInCell, locateUser } from './location';
import { randomNickname, WITHDRAWN_NICKNAME } from './nickname';

/** 라우터가 그대로 보낼 응답. 같은 Idempotency-Key의 재요청에 저장해 둔 값을 다시 돌려주기 위해 이 형태를 씁니다. */
export type HttpResult = { status: number; body: unknown };

type Deps = { db: Database; now: () => Date; moderate: ModerationPipeline };

const MINUTE_MS = 60 * 1000;

export const blockedError = (categories: ModerationCategory[]) =>
  new ApiError(422, 'MODERATION_BLOCKED', '게시할 수 없는 내용이 포함되어 있습니다.', {
    categories,
  });

/** 메모·답장 본문 검증. 답장은 maxLength에 REPLY_MAX_LENGTH를 넘깁니다. */
export function validateBody(raw: string, maxLength: number = MEMO_MAX_LENGTH): string {
  const body = normalizeBody(raw);
  if (countCharacters(body) === 0) throw new ApiError(422, 'MEMO_EMPTY', '내용을 입력해 주세요.');
  if (countCharacters(body) > maxLength) {
    throw new ApiError(422, 'MEMO_TOO_LONG', `${maxLength}자까지 쓸 수 있어요.`);
  }
  return body;
}

/** 공개 조회 조건: 만료 전, 비공개 처리 안 됨, 격자 연결 있음. 스케줄러와 무관하게 매 조회에서 검사합니다. */
function isVisible(at: Date): SQL {
  return and(gt(memos.expiresAt, at), isNull(memos.hiddenAt), isNotNull(memos.gridId))!;
}

const memoColumns = {
  id: memos.id,
  authorId: memos.authorId,
  gridId: memos.gridId,
  body: memos.body,
  scrapAllowed: memos.scrapAllowed,
  publishedAt: memos.publishedAt,
  expiresAt: memos.expiresAt,
  editedAt: memos.editedAt,
  hiddenAt: memos.hiddenAt,
  nickname: threadParticipants.nickname,
  authorWithdrawnAt: users.withdrawnAt,
  questionId: placeQuestions.id,
  questionPlace: placeQuestions.placeName,
  questionBody: placeQuestions.body,
};

export type MemoRow = {
  id: string;
  authorId: string;
  gridId: string | null;
  body: string;
  scrapAllowed: boolean;
  publishedAt: Date;
  expiresAt: Date;
  editedAt: Date | null;
  hiddenAt: Date | null;
  nickname: string | null;
  authorWithdrawnAt: Date | null;
  questionId: string | null;
  questionPlace: string | null;
  questionBody: string | null;
};

/** 공개 응답. 작성자 ID, 정확한 작성 시각, 정확한 만료 시각을 넣지 않습니다. */
export function toMemo(row: MemoRow, viewerId: string): Memo {
  return {
    id: row.id,
    body: row.body,
    nickname: row.authorWithdrawnAt ? WITHDRAWN_NICKNAME : (row.nickname ?? WITHDRAWN_NICKNAME),
    isMine: row.authorId === viewerId,
    scrapAllowed: row.scrapAllowed,
    edited: row.editedAt !== null,
    createdDate: displayDate(row.publishedAt),
    expiresAt: row.expiresAt.toISOString(),
    gridId: row.gridId ?? '',
    question:
      row.questionId && row.questionPlace !== null && row.questionBody !== null
        ? { id: row.questionId, placeName: row.questionPlace, body: row.questionBody }
        : null,
  };
}

export function encodeCursor(row: { publishedAt: Date; id: string }) {
  return Buffer.from(JSON.stringify([row.publishedAt.toISOString(), row.id])).toString('base64url');
}

export function decodeCursor(cursor: string): { publishedAt: Date; id: string } {
  try {
    const [iso, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as [string, string];
    const publishedAt = new Date(iso);
    if (Number.isNaN(publishedAt.getTime()) || typeof id !== 'string') throw new Error();
    return { publishedAt, id };
  } catch {
    throw new ApiError(400, 'VALIDATION_FAILED', '요청 형식이 올바르지 않습니다: cursor');
  }
}

export async function logModeration(
  tx: Database,
  subject: 'memo' | 'memo_edit' | 'reply',
  outcome: ModerationOutcome,
  at: Date,
) {
  const [log] = await tx
    .insert(moderationLogs)
    .values({
      subject,
      verdict: outcome.verdict,
      categories: outcome.categories,
      stage: outcome.stage,
      model: outcome.model,
      createdAt: at,
    })
    .returning({ id: moderationLogs.id });
  return log!.id;
}

/** 긴급차단: 게시하지 않고, 판정 결과와 범주만 작성자와 운영자 알림으로 남깁니다 (본문 저장 안 함). */
export async function notifyEmergency(
  tx: Database,
  userId: string,
  memoId: string | null,
  categories: ModerationCategory[],
  logId: string,
  at: Date,
) {
  await tx.insert(notifications).values([
    {
      audience: 'user',
      recipientId: userId,
      type: 'memo_emergency_blocked',
      memoId,
      payload: { categories },
      createdAt: at,
    },
    {
      audience: 'operator',
      type: 'memo_emergency_blocked',
      memoId,
      payload: { categories, moderationLogId: logId },
      createdAt: at,
    },
  ]);
}

/** 작성자 닉네임과 함께 메모 행을 조회합니다. 공개 여부는 호출하는 쪽에서 검사합니다. */
export async function findMemoRow(tx: Database, memoId: string): Promise<MemoRow | undefined> {
  const [row] = await tx
    .select(memoColumns)
    .from(memos)
    .innerJoin(users, eq(users.id, memos.authorId))
    .leftJoin(
      threadParticipants,
      and(eq(threadParticipants.memoId, memos.id), eq(threadParticipants.userId, memos.authorId)),
    )
    .leftJoin(placeQuestions, eq(placeQuestions.id, memos.questionId))
    .where(eq(memos.id, memoId));
  return row;
}

/**
 * 메모 공개: 메모 행, 작성자의 스레드 닉네임, 내 보관함(own) 복사본을 만듭니다.
 * 공개 시간은 at(게시 판정 또는 운영자 승인 시각)부터 계산합니다. 작성 요청과 운영자 승인이 함께 씁니다.
 */
export async function publishMemo(
  tx: Database,
  input: {
    authorId: string;
    gridId: string;
    body: string;
    scrapAllowed: boolean;
    questionId: string | null;
  },
  at: Date,
): Promise<MemoRow> {
  const [memo] = await tx
    .insert(memos)
    .values({ ...input, publishedAt: at, expiresAt: initialExpiry(at) })
    .returning({ id: memos.id });
  await tx.insert(threadParticipants).values({
    memoId: memo!.id,
    userId: input.authorId,
    nickname: randomNickname(),
    isAuthor: true,
    joinedAt: at,
  });
  const row = (await findMemoRow(tx, memo!.id))!;
  // 내 메모는 공개될 때 내 보관함(own)에 자동으로 보관합니다. 공개가 끝나도 나에게는 남습니다.
  await tx.insert(archiveItems).values({
    ownerId: input.authorId,
    kind: 'own',
    sourceMemoId: memo!.id,
    body: input.body,
    gridId: input.gridId,
    mine: true,
    placeName: row.questionPlace,
    memoDate: displayDate(at),
    archivedAt: at,
  });
  return row;
}

/** 수정본 공개: 본문을 바꾸고 내 보관함(own) 복사본도 함께 바꿉니다. 스크랩한 복사본은 그대로 둡니다. */
export async function applyMemoEdit(
  tx: Database,
  input: { memoId: string; authorId: string; body: string; scrapAllowed: boolean },
  at: Date,
) {
  await tx
    .update(memos)
    .set({ body: input.body, scrapAllowed: input.scrapAllowed, editedAt: at })
    .where(eq(memos.id, input.memoId));
  await tx
    .update(archiveItems)
    .set({ body: input.body })
    .where(
      and(
        eq(archiveItems.ownerId, input.authorId),
        eq(archiveItems.kind, 'own'),
        eq(archiveItems.sourceMemoId, input.memoId),
      ),
    );
}

export function createMemoService({ db, now, moderate }: Deps) {
  function selectMemos(tx: Database = db) {
    return tx
      .select(memoColumns)
      .from(memos)
      .innerJoin(users, eq(users.id, memos.authorId))
      .leftJoin(
        threadParticipants,
        and(eq(threadParticipants.memoId, memos.id), eq(threadParticipants.userId, memos.authorId)),
      )
      .leftJoin(placeQuestions, eq(placeQuestions.id, memos.questionId));
  }

  const findMemo = (memoId: string, tx: Database = db) => findMemoRow(tx, memoId);

  /** 격자에서 공개 중인 답장 수 + 반응 수가 가장 큰 메모. 같으면 최근 공개순이며, 최소 기준 미만이면 없음. */
  async function featuredInCell(gridId: string, at: Date) {
    const engagement = sql<number>`(
      (select count(*) from ${replies} where ${replies.memoId} = ${memos.id} and ${replies.hiddenAt} is null)
      + (select count(*) from ${reactions} where ${reactions.memoId} = ${memos.id})
    )`;
    const [row] = await selectMemos()
      .where(
        and(
          eq(memos.gridId, gridId),
          isVisible(at),
          sql`${engagement} >= ${FEATURED_MEMO_MIN_ENGAGEMENT}`,
        ),
      )
      .orderBy(desc(engagement), desc(memos.publishedAt), desc(memos.id))
      .limit(1);
    return row ?? null;
  }

  /** 물음표 핀 질문에 답할 수 있는지 확인합니다. 질문이 있는 격자 안에서만 답할 수 있습니다. */
  async function assertQuestionHere(questionId: string, gridId: string): Promise<string> {
    const [question] = await db
      .select({ id: placeQuestions.id, gridId: placeQuestions.gridId })
      .from(placeQuestions)
      .where(eq(placeQuestions.id, questionId));
    if (!question) throw new ApiError(404, 'QUESTION_NOT_FOUND', '이 질문은 더 이상 없어요.');
    if (question.gridId !== gridId) {
      throw new ApiError(403, 'LOCATION_OUT_OF_RANGE', '질문이 있는 곳 가까이에서 답할 수 있어요.');
    }
    return question.id;
  }

  /** 질문별 공개 중인 답 메모 수와 최신 답 미리보기. 질문은 운영자가 두는 몇 개뿐이라 질문마다 조회합니다. */
  async function questionAnswers(questionIds: string[]) {
    const at = now();
    const counts = new Map<string, number>();
    const previews = new Map<string, QuestionAnswerPreview[]>();
    if (questionIds.length === 0) return { counts, previews };
    const rows = await db
      .select({ questionId: memos.questionId, count: count() })
      .from(memos)
      .where(and(inArray(memos.questionId, questionIds), isVisible(at)))
      .groupBy(memos.questionId);
    for (const row of rows) if (row.questionId) counts.set(row.questionId, row.count);
    await Promise.all(
      [...counts.keys()].map(async (questionId) => {
        const latest = await selectMemos()
          .where(and(eq(memos.questionId, questionId), isVisible(at)))
          .orderBy(desc(memos.publishedAt), desc(memos.id))
          .limit(PROVISIONAL.QUESTION_ANSWER_PREVIEW_COUNT);
        previews.set(
          questionId,
          latest.map((row) => {
            const { id, nickname, body, createdDate } = toMemo(row, '');
            return { id, nickname, body, createdDate };
          }),
        );
      }),
    );
    return { counts, previews };
  }

  return {
    /**
     * 메모 작성. 순서: 입력 검증 → 중복 요청·생성 간격·같은 본문 확인 → 규칙·AI 검토 → 판정 반영.
     * publish만 공개 메모로 저장합니다. 공개 시간은 승인 시각부터 계산합니다.
     */
    async create(
      userId: string,
      requestKey: string,
      input: CreateMemoRequest,
    ): Promise<HttpResult> {
      const body = validateBody(input.body);
      const { gridId } = locateUser(input.location);
      const scrapAllowed = input.scrapAllowed ?? true;
      const questionId = input.questionId
        ? await assertQuestionHere(input.questionId, gridId)
        : null;
      const submittedAt = now();

      const claim = await db.transaction(async (tx) => {
        const inserted = await tx
          .insert(memoRequests)
          .values({ userId, requestKey, outcome: null, createdAt: submittedAt })
          .onConflictDoNothing()
          .returning({ key: memoRequests.requestKey });
        if (inserted.length === 0) {
          const [existing] = await tx
            .select({ outcome: memoRequests.outcome })
            .from(memoRequests)
            .where(and(eq(memoRequests.userId, userId), eq(memoRequests.requestKey, requestKey)));
          return { replay: (existing?.outcome ?? null) as HttpResult | null };
        }

        // 생성 간격은 마지막으로 공개된 메모부터 셉니다. 차단·보류된 글을 고쳐 다시 쓸 때는 기다리지 않습니다.
        const [user] = await tx
          .select({ last: users.lastMemoSubmittedAt })
          .from(users)
          .where(eq(users.id, userId))
          .for('update');
        const last = user?.last ?? null;
        if (last) {
          const elapsed = submittedAt.getTime() - last.getTime();
          const wait = MEMO_CREATE_INTERVAL_SECONDS * 1000 - elapsed;
          if (wait > 0) {
            // 예외로 트랜잭션을 롤백해 요청 기록도 남기지 않습니다.
            throw new ApiError(429, 'RATE_LIMITED', '잠시 후 다시 작성할 수 있어요.', {
              retryAfterSeconds: Math.ceil(wait / 1000),
            });
          }
        }

        // 도배 방지: 내가 공개 중인 메모와 본문이 같으면 다시 올리지 않습니다. 본문은 정규화된 값으로 저장돼 있습니다.
        const [duplicate] = await tx
          .select({ id: memos.id })
          .from(memos)
          .where(and(eq(memos.authorId, userId), eq(memos.body, body), isVisible(submittedAt)))
          .limit(1);
        if (duplicate) {
          throw new ApiError(422, 'MEMO_DUPLICATE', '같은 내용의 메모가 이미 공개되어 있어요.');
        }
        return { claimed: true };
      });

      if ('replay' in claim) {
        if (!claim.replay) {
          throw new ApiError(409, 'REQUEST_IN_PROGRESS', '이전 요청을 처리하고 있어요.');
        }
        return claim.replay;
      }

      try {
        const outcome = await moderate({ subject: 'memo', text: body });
        const decidedAt = now();

        return await db.transaction(async (tx) => {
          const logId = await logModeration(tx, 'memo', outcome, decidedAt);
          let result: HttpResult;

          if (outcome.verdict === 'publish') {
            const row = await publishMemo(
              tx,
              { authorId: userId, gridId, body, scrapAllowed, questionId },
              decidedAt,
            );
            await tx
              .update(users)
              .set({ lastMemoSubmittedAt: decidedAt })
              .where(eq(users.id, userId));
            result = {
              status: 201,
              body: { data: { status: 'published', memo: toMemo(row, userId) } },
            };
          } else if (outcome.verdict === 'hold') {
            await tx.insert(reviewQueue).values({
              kind: 'memo',
              authorId: userId,
              gridId,
              body,
              scrapAllowed,
              questionId,
              categories: outcome.categories,
              stage: outcome.stage,
              createdAt: decidedAt,
            });
            result = { status: 202, body: { data: { status: 'held' } } };
          } else {
            if (outcome.verdict === 'emergency_block') {
              await notifyEmergency(tx, userId, null, outcome.categories, logId, decidedAt);
            }
            result = { status: 422, body: blockedError(outcome.categories).toResponse() };
          }

          await tx
            .update(memoRequests)
            .set({ outcome: result })
            .where(and(eq(memoRequests.userId, userId), eq(memoRequests.requestKey, requestKey)));
          return result;
        });
      } catch (err) {
        // 처리하지 못한 요청은 기록을 지워 같은 키로 다시 시도할 수 있게 합니다.
        await db
          .delete(memoRequests)
          .where(and(eq(memoRequests.userId, userId), eq(memoRequests.requestKey, requestKey)));
        throw err;
      }
    },

    /**
     * 주변 격자별 공개 메모 수. 본문은 주지 않습니다. 본문은 사용자가 있는 격자에서만 열립니다.
     * 물음표 핀(운영자 질문)은 거리와 관계없이 모두 돌려줍니다. 답하기는 그 칸 안에서만 됩니다(accessible).
     * 질문마다 공개 중인 답 메모 수와 최신 답 몇 개(미리보기)도 거리와 관계없이 줍니다.
     */
    async nearby(location: LocationInput): Promise<NearbyResponse> {
      const current = locateUser(location);
      const ids = cellsAround(current, PROVISIONAL.NEARBY_PIN_RADIUS_CELLS);
      const rows = await db
        .select({ gridId: memos.gridId, count: count() })
        .from(memos)
        .where(and(inArray(memos.gridId, ids), isVisible(now())))
        .groupBy(memos.gridId);
      const questions = await db
        .select({
          id: placeQuestions.id,
          gridId: placeQuestions.gridId,
          placeName: placeQuestions.placeName,
          body: placeQuestions.body,
        })
        .from(placeQuestions);
      const answers = await questionAnswers(questions.map((question) => question.id));

      return {
        currentGridId: current.gridId,
        questions: questions.flatMap((question) => {
          const cell = parseGridId(question.gridId);
          if (!cell) return [];
          return [
            {
              ...question,
              center: cellCenter(cell),
              accessible: cell.gridId === current.gridId,
              answerCount: answers.counts.get(question.id) ?? 0,
              answers: answers.previews.get(question.id) ?? [],
            },
          ];
        }),
        cells: rows.flatMap((row) => {
          const cell = row.gridId ? parseGridId(row.gridId) : null;
          if (!cell) return [];
          return [
            {
              gridId: cell.gridId,
              center: cellCenter(cell),
              count: row.count,
              accessible: cell.gridId === current.gridId,
            },
          ];
        }),
      };
    },

    /**
     * 사용자가 있는 격자의 메모 목록 (최신 공개순). 다른 격자를 요청하면 거절합니다.
     * 첫 페이지에는 답장+반응 수가 가장 많은 메모를 featured로 함께 줍니다.
     */
    async listInCell(
      userId: string,
      input: { gridId: string; location: LocationInput; cursor?: string; limit: number },
    ): Promise<MemoPage> {
      assertInCell(input.location, input.gridId);
      const at = now();
      const conditions = [eq(memos.gridId, input.gridId), isVisible(at)];
      if (input.cursor) {
        const cursor = decodeCursor(input.cursor);
        conditions.push(
          or(
            lt(memos.publishedAt, cursor.publishedAt),
            and(eq(memos.publishedAt, cursor.publishedAt), lt(memos.id, cursor.id)),
          )!,
        );
      }
      const rows = await selectMemos()
        .where(and(...conditions))
        .orderBy(desc(memos.publishedAt), desc(memos.id))
        .limit(input.limit + 1);

      const page = rows.slice(0, input.limit);
      const featured = input.cursor ? null : await featuredInCell(input.gridId, at);
      return {
        items: page.map((row) => toMemo(row, userId)),
        nextCursor: rows.length > input.limit ? encodeCursor(page[page.length - 1]!) : null,
        featured: featured ? toMemo(featured, userId) : null,
      };
    },

    /** 메모 상세. 만료·비공개면 410, 같은 격자 밖이면 403이며 어느 경우에도 본문을 주지 않습니다. */
    async view(userId: string, memoId: string, location: LocationInput): Promise<Memo> {
      const row = await findMemo(memoId);
      if (!row) throw new ApiError(404, 'MEMO_NOT_FOUND', '메모를 찾을 수 없어요.');
      const at = now();
      if (row.expiresAt <= at || row.hiddenAt || !row.gridId) {
        throw new ApiError(410, 'MEMO_GONE', '공개가 끝난 메모예요.');
      }
      assertInCell(location, row.gridId);
      return toMemo(row, userId);
    },

    /**
     * 작성 후 10분 안에만 수정할 수 있습니다. 본문이 바뀌면 다시 검토하며, 공개 시간은 바뀌지 않습니다.
     * 수정본이 보류되면 원본을 그대로 공개하고 작성자와 운영자에게 알립니다.
     */
    async update(userId: string, memoId: string, input: UpdateMemoRequest): Promise<HttpResult> {
      const row = await findMemo(memoId);
      if (!row) throw new ApiError(404, 'MEMO_NOT_FOUND', '메모를 찾을 수 없어요.');
      if (row.authorId !== userId) {
        throw new ApiError(403, 'FORBIDDEN', '내가 쓴 메모만 수정할 수 있어요.');
      }
      const at = now();
      if (row.expiresAt <= at || row.hiddenAt || !row.gridId) {
        throw new ApiError(410, 'MEMO_GONE', '공개가 끝난 메모예요.');
      }
      if (at.getTime() - row.publishedAt.getTime() > MEMO_EDIT_WINDOW_MINUTES * MINUTE_MS) {
        throw new ApiError(
          422,
          'EDIT_WINDOW_CLOSED',
          `작성 후 ${MEMO_EDIT_WINDOW_MINUTES}분이 지나 수정할 수 없어요.`,
        );
      }

      const gridId = row.gridId;
      const scrapAllowed = input.scrapAllowed ?? row.scrapAllowed;
      const body = input.body === undefined ? row.body : validateBody(input.body);

      if (body === row.body) {
        await db.update(memos).set({ scrapAllowed }).where(eq(memos.id, memoId));
        const updated = (await findMemo(memoId))!;
        return {
          status: 200,
          body: { data: { status: 'published', memo: toMemo(updated, userId) } },
        };
      }

      const outcome = await moderate({ subject: 'memo_edit', text: body });
      const decidedAt = now();

      return db.transaction(async (tx) => {
        const logId = await logModeration(tx, 'memo_edit', outcome, decidedAt);

        if (outcome.verdict === 'publish') {
          await applyMemoEdit(tx, { memoId, authorId: userId, body, scrapAllowed }, decidedAt);
          const updated = (await findMemo(memoId, tx))!;
          return {
            status: 200,
            body: { data: { status: 'published', memo: toMemo(updated, userId) } },
          };
        }

        if (outcome.verdict === 'hold') {
          const [review] = await tx
            .insert(reviewQueue)
            .values({
              kind: 'memo_edit',
              authorId: userId,
              memoId,
              gridId,
              body,
              scrapAllowed,
              categories: outcome.categories,
              stage: outcome.stage,
              createdAt: decidedAt,
            })
            .returning({ id: reviewQueue.id });
          await tx.insert(notifications).values([
            {
              audience: 'user',
              recipientId: userId,
              type: 'memo_edit_held',
              memoId,
              payload: {},
              createdAt: decidedAt,
            },
            {
              audience: 'operator',
              type: 'memo_edit_held',
              memoId,
              payload: { reviewId: review!.id },
              createdAt: decidedAt,
            },
          ]);
          return { status: 202, body: { data: { status: 'held' } } };
        }

        if (outcome.verdict === 'emergency_block') {
          await notifyEmergency(tx, userId, memoId, outcome.categories, logId, decidedAt);
        }
        return { status: 422, body: blockedError(outcome.categories).toResponse() };
      });
    },

    /** 작성자가 공개 메모를 삭제합니다. 스레드 참여자 기록도 함께 지워집니다. */
    async remove(userId: string, memoId: string): Promise<void> {
      const row = await findMemo(memoId);
      if (!row) throw new ApiError(404, 'MEMO_NOT_FOUND', '메모를 찾을 수 없어요.');
      if (row.authorId !== userId) {
        throw new ApiError(403, 'FORBIDDEN', '내가 쓴 메모만 삭제할 수 있어요.');
      }
      await db.delete(memos).where(eq(memos.id, memoId));
    },
  };
}

export type MemoService = ReturnType<typeof createMemoService>;
