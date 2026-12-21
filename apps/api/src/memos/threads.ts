import {
  displayDate,
  extendedExpiry,
  isExpired,
  REACTION_KINDS,
  REPLY_MAX_LENGTH,
  REPLY_PREVIEW_COUNT,
  type CreateReplyRequest,
  type LocationInput,
  type MemoThread,
  type ReactionKind,
  type ReactionSummary,
  type Reply,
  type ReplyPage,
  type ScrapResult,
} from '@echo/shared';
import { and, asc, count, eq, gt, inArray, isNull, or, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { Database } from '../db';
import {
  archiveItems,
  memoRequests,
  memos,
  notifications,
  reactions,
  replies,
  reviewQueue,
  threadParticipants,
  users,
} from '../db/schema';
import { ApiError } from '../http/errors';
import type { ModerationPipeline } from '../moderation/pipeline';
import { assertInCell } from './location';
import { pickNickname, WITHDRAWN_NICKNAME } from './nickname';
import {
  blockedError,
  decodeCursor,
  encodeCursor,
  findMemoRow,
  logModeration,
  notifyEmergency,
  toMemo,
  validateBody,
  type HttpResult,
  type MemoRow,
} from './service';

type Deps = { db: Database; now: () => Date; moderate: ModerationPipeline };

/** 답장의 답장에 보여 주는 대상 요약 길이 (코드 포인트) */
const EXCERPT_LENGTH = 20;
const HIDDEN_PARENT_EXCERPT = '볼 수 없는 답장이에요.';

function excerpt(body: string): string {
  const chars = [...body];
  return chars.length > EXCERPT_LENGTH ? `${chars.slice(0, EXCERPT_LENGTH).join('')}…` : body;
}

const parent = alias(replies, 'parent');
const parentParticipant = alias(threadParticipants, 'parent_participant');
const parentUser = alias(users, 'parent_user');

const replyColumns = {
  id: replies.id,
  body: replies.body,
  authorId: replies.authorId,
  publishedAt: replies.publishedAt,
  nickname: threadParticipants.nickname,
  isAuthor: threadParticipants.isAuthor,
  authorWithdrawnAt: users.withdrawnAt,
  parentId: parent.id,
  parentBody: parent.body,
  parentHiddenAt: parent.hiddenAt,
  parentNickname: parentParticipant.nickname,
  parentWithdrawnAt: parentUser.withdrawnAt,
};

type ReplyRow = {
  id: string;
  body: string;
  authorId: string;
  publishedAt: Date;
  nickname: string | null;
  isAuthor: boolean | null;
  authorWithdrawnAt: Date | null;
  parentId: string | null;
  parentBody: string | null;
  parentHiddenAt: Date | null;
  parentNickname: string | null;
  parentWithdrawnAt: Date | null;
};

/** 공개 응답. 작성자 ID와 정확한 작성 시각을 넣지 않습니다. */
function toReply(row: ReplyRow, viewerId: string): Reply {
  return {
    id: row.id,
    body: row.body,
    nickname: row.authorWithdrawnAt ? WITHDRAWN_NICKNAME : (row.nickname ?? WITHDRAWN_NICKNAME),
    isMine: row.authorId === viewerId,
    isAuthor: row.isAuthor ?? false,
    parent: row.parentId
      ? {
          id: row.parentId,
          nickname: row.parentWithdrawnAt
            ? WITHDRAWN_NICKNAME
            : (row.parentNickname ?? WITHDRAWN_NICKNAME),
          excerpt: row.parentHiddenAt ? HIDDEN_PARENT_EXCERPT : excerpt(row.parentBody ?? ''),
        }
      : null,
    createdDate: displayDate(row.publishedAt),
  };
}

function selectReplies(tx: Database) {
  return tx
    .select(replyColumns)
    .from(replies)
    .innerJoin(users, eq(users.id, replies.authorId))
    .leftJoin(
      threadParticipants,
      and(
        eq(threadParticipants.memoId, replies.memoId),
        eq(threadParticipants.userId, replies.authorId),
      ),
    )
    .leftJoin(parent, eq(parent.id, replies.parentReplyId))
    .leftJoin(
      parentParticipant,
      and(
        eq(parentParticipant.memoId, parent.memoId),
        eq(parentParticipant.userId, parent.authorId),
      ),
    )
    .leftJoin(parentUser, eq(parentUser.id, parent.authorId));
}

const visibleReplies = (memoId: string) =>
  and(eq(replies.memoId, memoId), isNull(replies.hiddenAt))!;

const gone = () => new ApiError(410, 'MEMO_GONE', '공개가 끝난 메모예요.');

/** 스레드 닉네임. 처음 참여할 때 같은 스레드에서 쓰이지 않은 이름을 만들고 이후 재사용합니다. */
async function ensureParticipant(tx: Database, memoId: string, userId: string, at: Date) {
  const [existing] = await tx
    .select({ nickname: threadParticipants.nickname })
    .from(threadParticipants)
    .where(and(eq(threadParticipants.memoId, memoId), eq(threadParticipants.userId, userId)));
  if (existing) return;
  const taken = await tx
    .select({ nickname: threadParticipants.nickname })
    .from(threadParticipants)
    .where(eq(threadParticipants.memoId, memoId));
  await tx.insert(threadParticipants).values({
    memoId,
    userId,
    nickname: pickNickname(new Set(taken.map((row) => row.nickname))),
    isAuthor: false,
    joinedAt: at,
  });
}

/** 답장 알림: 원본 작성자와 대상 답장 작성자에게 저장합니다. 본인, 탈퇴자, 알림을 끈 사용자는 제외합니다. */
async function notifyReply(
  tx: Database,
  recipients: string[],
  replierId: string,
  memoId: string,
  replyId: string,
  at: Date,
) {
  const ids = [...new Set(recipients)].filter((id) => id !== replierId);
  if (ids.length === 0) return;
  const targets = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(inArray(users.id, ids), eq(users.notifyReplies, true), isNull(users.withdrawnAt)));
  if (targets.length === 0) return;
  await tx.insert(notifications).values(
    targets.map((target) => ({
      audience: 'user' as const,
      recipientId: target.id,
      type: 'reply_published',
      memoId,
      payload: { replyId },
      createdAt: at,
    })),
  );
}

/**
 * 답장 공개: 참여자로 등록하고 답장을 저장한 뒤 원본·대상 답장 작성자에게 알립니다.
 * 원본 메모가 공개 중이 아니면(만료·비공개·격자 연결 없음) 아무것도 하지 않고 null을 돌려줍니다.
 *
 * extend: 공개 시간을 늘릴지. 사용자가 쓴 답장은 늘리고(최대 72시간), 보류됐다가 운영자가 승인한
 * 답장은 늘리지 않습니다(docs/decisions/mvp-policies.md "공개 시간").
 */
export async function publishReply(
  tx: Database,
  input: { memoId: string; authorId: string; parentReplyId: string | null; body: string },
  at: Date,
  options: { extend: boolean },
): Promise<{ replyId: string; expiresAt: Date } | null> {
  // 동시에 들어온 답장이 연장을 덮어쓰지 않도록 메모 행을 잠급니다.
  const [locked] = await tx
    .select({
      authorId: memos.authorId,
      publishedAt: memos.publishedAt,
      expiresAt: memos.expiresAt,
      hiddenAt: memos.hiddenAt,
      gridId: memos.gridId,
    })
    .from(memos)
    .where(eq(memos.id, input.memoId))
    .for('update');
  if (!locked || locked.hiddenAt || !locked.gridId || isExpired(locked.expiresAt, at)) return null;
  const expiresAt = options.extend ? extendedExpiry(locked, at) : locked.expiresAt;
  if (!expiresAt) return null;

  await ensureParticipant(tx, input.memoId, input.authorId, at);
  const [reply] = await tx
    .insert(replies)
    .values({
      memoId: input.memoId,
      parentReplyId: input.parentReplyId,
      authorId: input.authorId,
      body: input.body,
      publishedAt: at,
    })
    .returning({ id: replies.id });
  if (options.extend) {
    await tx.update(memos).set({ expiresAt }).where(eq(memos.id, input.memoId));
  }

  const recipients = [locked.authorId];
  if (input.parentReplyId) {
    const [target] = await tx
      .select({ authorId: replies.authorId })
      .from(replies)
      .where(eq(replies.id, input.parentReplyId));
    if (target) recipients.push(target.authorId);
  }
  await notifyReply(tx, recipients, input.authorId, input.memoId, reply!.id, at);
  return { replyId: reply!.id, expiresAt };
}

/**
 * 답장과 반응. 원본 메모가 공개 중일 때만 쓰고 읽을 수 있습니다.
 *
 * 접근 조건: 같은 격자 안에서 위치 인증을 하거나, 이 스레드에 답장이 공개된 참여자여야 합니다.
 * 참여자는 장소를 벗어나도(알림에서 재진입) 위치 없이 읽고 답장할 수 있습니다.
 */
export function createThreadService({ db, now, moderate }: Deps) {
  async function isReplyParticipant(tx: Database, userId: string, memoId: string) {
    const [row] = await tx
      .select({ id: replies.id })
      .from(replies)
      .where(and(visibleReplies(memoId), eq(replies.authorId, userId)))
      .limit(1);
    return Boolean(row);
  }

  /** 공개 중인 메모를 찾고 접근 권한을 확인합니다. 어느 경우에도 실패하면 본문을 주지 않습니다. */
  async function openThread(
    tx: Database,
    userId: string,
    memoId: string,
    location: LocationInput | undefined,
  ): Promise<MemoRow & { gridId: string }> {
    const row = await findMemoRow(tx, memoId);
    if (!row) throw new ApiError(404, 'MEMO_NOT_FOUND', '메모를 찾을 수 없어요.');
    if (row.expiresAt <= now() || row.hiddenAt || !row.gridId) throw gone();
    const gridId = row.gridId;
    if (await isReplyParticipant(tx, userId, memoId)) return { ...row, gridId };
    if (!location) {
      throw new ApiError(403, 'LOCATION_OUT_OF_RANGE', '메모가 있는 장소 안에서만 열 수 있어요.');
    }
    assertInCell(location, gridId);
    return { ...row, gridId };
  }

  async function reactionSummary(
    tx: Database,
    memoId: string,
    userId: string,
  ): Promise<ReactionSummary> {
    const rows = await tx
      .select({ kind: reactions.kind, count: count() })
      .from(reactions)
      .where(eq(reactions.memoId, memoId))
      .groupBy(reactions.kind);
    const mine = await tx
      .select({ kind: reactions.kind })
      .from(reactions)
      .where(and(eq(reactions.memoId, memoId), eq(reactions.userId, userId)));
    const counts = Object.fromEntries(REACTION_KINDS.map((kind) => [kind, 0])) as Record<
      ReactionKind,
      number
    >;
    for (const row of rows) counts[row.kind] = row.count;
    const minePressed = new Set(mine.map((row) => row.kind));
    return { counts, mine: REACTION_KINDS.filter((kind) => minePressed.has(kind)) };
  }

  /** 시간순(오래된 답장부터) 페이지 */
  async function replyPage(
    tx: Database,
    memoId: string,
    userId: string,
    limit: number,
    cursor?: string,
  ): Promise<ReplyPage> {
    const conditions: SQL[] = [visibleReplies(memoId)];
    if (cursor) {
      const after = decodeCursor(cursor);
      conditions.push(
        or(
          gt(replies.publishedAt, after.publishedAt),
          and(eq(replies.publishedAt, after.publishedAt), gt(replies.id, after.id)),
        )!,
      );
    }
    const rows = await selectReplies(tx)
      .where(and(...conditions))
      .orderBy(asc(replies.publishedAt), asc(replies.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    return {
      items: page.map((row) => toReply(row, userId)),
      nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]!) : null,
    };
  }

  async function isScrapped(userId: string, memoId: string) {
    const [row] = await db
      .select({ id: archiveItems.id })
      .from(archiveItems)
      .where(
        and(
          eq(archiveItems.ownerId, userId),
          eq(archiveItems.kind, 'scrap'),
          eq(archiveItems.sourceMemoId, memoId),
        ),
      );
    return Boolean(row);
  }

  return {
    /** 상세 화면: 메모, 반응, 답장 미리보기와 전체 답장 수 */
    async thread(userId: string, memoId: string, location?: LocationInput): Promise<MemoThread> {
      const row = await openThread(db, userId, memoId, location);
      const reactionsSummary = await reactionSummary(db, memoId, userId);
      const preview = await replyPage(db, memoId, userId, REPLY_PREVIEW_COUNT);
      const [total] = await db
        .select({ count: count() })
        .from(replies)
        .where(visibleReplies(memoId));
      return {
        memo: toMemo(row, userId),
        reactions: reactionsSummary,
        replies: preview,
        replyCount: total?.count ?? 0,
        scrapped: await isScrapped(userId, memoId),
      };
    },

    async listReplies(
      userId: string,
      memoId: string,
      input: { location?: LocationInput; cursor?: string; limit: number },
    ): Promise<ReplyPage> {
      await openThread(db, userId, memoId, input.location);
      return replyPage(db, memoId, userId, input.limit, input.cursor);
    },

    /**
     * 스크랩: 내 메모, 또는 작성자가 스크랩을 허용한 다른 사람의 메모를 내 보관함에 복사본으로 저장합니다.
     * 공개 메모가 만료·삭제되어도 보관 항목은 남습니다.
     */
    async scrap(userId: string, memoId: string, location?: LocationInput): Promise<ScrapResult> {
      const row = await openThread(db, userId, memoId, location);
      const mine = row.authorId === userId;
      if (!mine && !row.scrapAllowed) {
        throw new ApiError(403, 'SCRAP_NOT_ALLOWED', '작성자가 스크랩을 허용하지 않은 메모예요.');
      }
      await db
        .insert(archiveItems)
        .values({
          ownerId: userId,
          kind: 'scrap',
          sourceMemoId: memoId,
          body: row.body,
          gridId: row.gridId,
          mine,
          authorNickname: mine || row.authorWithdrawnAt ? null : row.nickname,
          placeName: row.questionPlace,
          memoDate: displayDate(row.publishedAt),
          archivedAt: now(),
        })
        .onConflictDoNothing();
      return { scrapped: true };
    },

    /** 스크랩 취소. 내 보관함의 항목만 지우며 위치 확인이 필요 없습니다. */
    async unscrap(userId: string, memoId: string): Promise<ScrapResult> {
      await db
        .delete(archiveItems)
        .where(
          and(
            eq(archiveItems.ownerId, userId),
            eq(archiveItems.kind, 'scrap'),
            eq(archiveItems.sourceMemoId, memoId),
          ),
        );
      return { scrapped: false };
    },

    /**
     * 답장 삭제. 내가 쓴 답장만 지울 수 있고 위치 확인은 필요 없습니다.
     * 다른 사람이 단 답장의 답장은 남겨 두기 위해 행을 지우지 않고 숨깁니다(hidden_at).
     * 숨긴 답장은 목록·답장 수에서 빠지고, 그 답장에 달린 답장은 대상 요약이 "볼 수 없는 답장이에요."로 보입니다.
     */
    async deleteReply(userId: string, memoId: string, replyId: string): Promise<void> {
      const [row] = await db
        .select({ authorId: replies.authorId })
        .from(replies)
        .where(and(visibleReplies(memoId), eq(replies.id, replyId)));
      if (!row) throw new ApiError(404, 'REPLY_NOT_FOUND', '답장을 찾을 수 없어요.');
      if (row.authorId !== userId) {
        throw new ApiError(403, 'FORBIDDEN', '내가 쓴 답장만 삭제할 수 있어요.');
      }
      await db.update(replies).set({ hiddenAt: now() }).where(eq(replies.id, replyId));
    },

    /** 반응 켜기·끄기. 종류마다 따로 남기며 한 사람이 세 종류를 모두 남길 수 있습니다. */
    async setReaction(
      userId: string,
      memoId: string,
      input: { location?: LocationInput; kind: ReactionKind; active: boolean },
    ): Promise<ReactionSummary> {
      await openThread(db, userId, memoId, input.location);
      if (input.active) {
        await db
          .insert(reactions)
          .values({ memoId, userId, kind: input.kind, createdAt: now() })
          .onConflictDoNothing();
      } else {
        await db
          .delete(reactions)
          .where(
            and(
              eq(reactions.memoId, memoId),
              eq(reactions.userId, userId),
              eq(reactions.kind, input.kind),
            ),
          );
      }
      return reactionSummary(db, memoId, userId);
    },

    /**
     * 답장 작성. 순서: 입력 검증 → 접근 확인 → 중복 요청 확인 → 규칙·AI 검토(대상 문맥 포함) → 판정 반영.
     * publish만 공개하며, 공개될 때 참여자로 등록하고 공개 시간을 3시간 늘립니다(최대 72시간).
     */
    async createReply(
      userId: string,
      memoId: string,
      requestKey: string,
      input: CreateReplyRequest,
    ): Promise<HttpResult> {
      const body = validateBody(input.body, REPLY_MAX_LENGTH);
      const memo = await openThread(db, userId, memoId, input.location);

      let context = memo.body;
      if (input.parentReplyId) {
        const [target] = await db
          .select({ body: replies.body })
          .from(replies)
          .where(and(visibleReplies(memoId), eq(replies.id, input.parentReplyId)));
        if (!target) throw new ApiError(404, 'REPLY_NOT_FOUND', '답장할 대상을 찾을 수 없어요.');
        context = target.body;
      }

      const submittedAt = now();
      const inserted = await db
        .insert(memoRequests)
        .values({ userId, requestKey, outcome: null, createdAt: submittedAt })
        .onConflictDoNothing()
        .returning({ key: memoRequests.requestKey });
      if (inserted.length === 0) {
        const [existing] = await db
          .select({ outcome: memoRequests.outcome })
          .from(memoRequests)
          .where(and(eq(memoRequests.userId, userId), eq(memoRequests.requestKey, requestKey)));
        if (!existing?.outcome) {
          throw new ApiError(409, 'REQUEST_IN_PROGRESS', '이전 요청을 처리하고 있어요.');
        }
        return existing.outcome as HttpResult;
      }

      try {
        const outcome = await moderate({ subject: 'reply', text: body, context });
        const decidedAt = now();

        return await db.transaction(async (tx) => {
          const logId = await logModeration(tx, 'reply', outcome, decidedAt);
          let result: HttpResult;

          if (outcome.verdict === 'publish') {
            const published = await publishReply(
              tx,
              { memoId, authorId: userId, parentReplyId: input.parentReplyId ?? null, body },
              decidedAt,
              { extend: true },
            );
            if (!published) throw gone();
            const { replyId, expiresAt } = published;

            const [row] = await selectReplies(tx).where(eq(replies.id, replyId));
            result = {
              status: 201,
              body: {
                data: {
                  status: 'published',
                  reply: toReply(row!, userId),
                  expiresAt: expiresAt.toISOString(),
                },
              },
            };
          } else if (outcome.verdict === 'hold') {
            await tx.insert(reviewQueue).values({
              kind: 'reply',
              authorId: userId,
              memoId,
              parentReplyId: input.parentReplyId ?? null,
              gridId: memo.gridId,
              body,
              scrapAllowed: false,
              categories: outcome.categories,
              stage: outcome.stage,
              createdAt: decidedAt,
            });
            result = { status: 202, body: { data: { status: 'held' } } };
          } else {
            if (outcome.verdict === 'emergency_block') {
              await notifyEmergency(tx, userId, memoId, outcome.categories, logId, decidedAt);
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
  };
}

export type ThreadService = ReturnType<typeof createThreadService>;
