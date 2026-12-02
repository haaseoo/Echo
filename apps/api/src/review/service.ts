import { isExpired } from '@echo/shared';
import { and, asc, eq, gt, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';

import type { Database } from '../db';
import { memos, notifications, reviewQueue, users } from '../db/schema';
import { applyMemoEdit, publishMemo } from '../memos/service';
import { publishReply } from '../memos/threads';

/**
 * 운영자 검토: 보류된 메모·수정본·답장을 승인하거나 반려합니다.
 * 운영자가 직접 처리할 때만 공개하며, 시간이 지나도 자동으로 공개하지 않습니다.
 *
 * 처리 결과(review_queue.resolution)
 * - approved: 승인해 공개함
 * - rejected: 반려함
 * - stale: 승인했지만 공개할 수 없는 상태라 닫음 (원본 만료·비공개, 작성자 탈퇴)
 * - superseded: 작성자가 같은 메모를 더 새로 고쳐서 이 수정본은 닫음
 */
export type ReviewResolution = 'approved' | 'rejected' | 'stale' | 'superseded';

type ReviewItem = typeof reviewQueue.$inferSelect;

const reviewIdSchema = z.uuid();

/** 운영자 명령어용 오류. 운영 도구 API를 만들 때 공용 오류 코드로 옮깁니다. */
export class ReviewError extends Error {
  constructor(
    readonly code: 'REVIEW_NOT_FOUND' | 'REVIEW_RESOLVED',
    message: string,
  ) {
    super(message);
  }
}

export function createReviewService({ db, now }: { db: Database; now: () => Date }) {
  /** 처리 안 된 항목을 잠급니다. 두 운영자가 같은 항목을 동시에 처리해도 한 번만 반영됩니다. */
  async function lockOpen(tx: Database, reviewId: string): Promise<ReviewItem> {
    const notFound = new ReviewError('REVIEW_NOT_FOUND', '검토 항목을 찾을 수 없어요.');
    if (!reviewIdSchema.safeParse(reviewId).success) throw notFound;
    const [item] = await tx
      .select()
      .from(reviewQueue)
      .where(eq(reviewQueue.id, reviewId))
      .for('update');
    if (!item) throw notFound;
    if (item.resolvedAt) {
      throw new ReviewError('REVIEW_RESOLVED', `이미 처리한 항목이에요 (${item.resolution}).`);
    }
    return item;
  }

  async function resolve(tx: Database, reviewId: string, resolution: ReviewResolution, at: Date) {
    await tx
      .update(reviewQueue)
      .set({ resolvedAt: at, resolution })
      .where(eq(reviewQueue.id, reviewId));
  }

  /** 작성자 알림 (저장만). 본문과 검토 사유는 넣지 않습니다. 대체된 수정본은 알리지 않습니다. */
  async function notifyAuthor(
    tx: Database,
    item: ReviewItem,
    resolution: ReviewResolution,
    memoId: string | null,
    at: Date,
  ) {
    if (resolution === 'superseded') return;
    await tx.insert(notifications).values({
      audience: 'user',
      recipientId: item.authorId,
      type: resolution === 'approved' ? 'review_approved' : 'review_rejected',
      memoId,
      payload: { kind: item.kind },
      createdAt: at,
    });
  }

  /**
   * 수정본 승인. 원본이 공개 중이어야 하고, 작성자의 마지막 수정이어야 합니다.
   * 같은 메모에 더 새 수정본이 보류 중이거나, 보류된 뒤 다른 수정이 이미 공개됐다면 superseded로 닫습니다.
   */
  async function approveEdit(tx: Database, item: ReviewItem, at: Date): Promise<ReviewResolution> {
    if (!item.memoId) return 'stale';
    const [memo] = await tx
      .select({
        expiresAt: memos.expiresAt,
        hiddenAt: memos.hiddenAt,
        gridId: memos.gridId,
        editedAt: memos.editedAt,
      })
      .from(memos)
      .where(eq(memos.id, item.memoId))
      .for('update');
    if (!memo || memo.hiddenAt || !memo.gridId || isExpired(memo.expiresAt, at)) return 'stale';
    if (memo.editedAt && memo.editedAt > item.createdAt) return 'superseded';
    const [newer] = await tx
      .select({ id: reviewQueue.id })
      .from(reviewQueue)
      .where(
        and(
          eq(reviewQueue.kind, 'memo_edit'),
          eq(reviewQueue.memoId, item.memoId),
          isNull(reviewQueue.resolvedAt),
          gt(reviewQueue.createdAt, item.createdAt),
        ),
      )
      .limit(1);
    if (newer) return 'superseded';

    await applyMemoEdit(
      tx,
      {
        memoId: item.memoId,
        authorId: item.authorId,
        body: item.body,
        scrapAllowed: item.scrapAllowed,
      },
      at,
    );
    // 이보다 오래된 미처리 수정본은 이 수정으로 대체됐습니다.
    await tx
      .update(reviewQueue)
      .set({ resolvedAt: at, resolution: 'superseded' satisfies ReviewResolution })
      .where(
        and(
          eq(reviewQueue.kind, 'memo_edit'),
          eq(reviewQueue.memoId, item.memoId),
          isNull(reviewQueue.resolvedAt),
          ne(reviewQueue.id, item.id),
        ),
      );
    return 'approved';
  }

  return {
    /** 처리 안 된 항목 (오래된 순) */
    async list() {
      return db
        .select({
          id: reviewQueue.id,
          kind: reviewQueue.kind,
          memoId: reviewQueue.memoId,
          body: reviewQueue.body,
          categories: reviewQueue.categories,
          stage: reviewQueue.stage,
          createdAt: reviewQueue.createdAt,
        })
        .from(reviewQueue)
        .where(isNull(reviewQueue.resolvedAt))
        .orderBy(asc(reviewQueue.createdAt), asc(reviewQueue.id));
    },

    /**
     * 승인. 공개 시간은 승인 시각부터 계산합니다(새 메모는 승인 시각부터 24시간).
     * 승인된 답장은 원본의 공개 시간을 늘리지 않습니다. 승인은 작성 간격(60초)에 반영하지 않습니다.
     */
    async approve(
      reviewId: string,
    ): Promise<{ resolution: ReviewResolution; memoId: string | null }> {
      return db.transaction(async (tx) => {
        const item = await lockOpen(tx, reviewId);
        const at = now();
        let resolution: ReviewResolution = 'stale';
        let memoId = item.memoId;

        const [author] = await tx
          .select({ withdrawnAt: users.withdrawnAt })
          .from(users)
          .where(eq(users.id, item.authorId));
        if (author && !author.withdrawnAt) {
          if (item.kind === 'memo') {
            const row = await publishMemo(
              tx,
              {
                authorId: item.authorId,
                gridId: item.gridId,
                body: item.body,
                scrapAllowed: item.scrapAllowed,
                questionId: item.questionId,
              },
              at,
            );
            resolution = 'approved';
            memoId = row.id;
          } else if (item.kind === 'memo_edit') {
            resolution = await approveEdit(tx, item, at);
          } else if (item.memoId) {
            const published = await publishReply(
              tx,
              {
                memoId: item.memoId,
                authorId: item.authorId,
                parentReplyId: item.parentReplyId,
                body: item.body,
              },
              at,
              { extend: false },
            );
            if (published) resolution = 'approved';
          }
        }

        await resolve(tx, item.id, resolution, at);
        await notifyAuthor(tx, item, resolution, memoId, at);
        return { resolution, memoId: resolution === 'approved' ? memoId : null };
      });
    },

    /** 반려. 공개하지 않습니다. */
    async reject(reviewId: string): Promise<{ resolution: ReviewResolution }> {
      return db.transaction(async (tx) => {
        const item = await lockOpen(tx, reviewId);
        const at = now();
        await resolve(tx, item.id, 'rejected', at);
        await notifyAuthor(tx, item, 'rejected', item.memoId, at);
        return { resolution: 'rejected' };
      });
    },
  };
}
