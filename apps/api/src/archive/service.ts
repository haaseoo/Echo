import {
  displayDate,
  type ArchiveItem,
  type ArchiveListQuery,
  type ArchivePage,
} from '@echo/shared';
import { and, count, desc, eq, inArray, isNull, lt, or } from 'drizzle-orm';

import type { Database } from '../db';
import { archiveItems, memos, reactions, replies, reviewQueue } from '../db/schema';
import { ApiError } from '../http/errors';
import { placeOfGrid } from '../places/district';

type Deps = { db: Database; now: () => Date };

function encodeCursor(row: { archivedAt: Date; id: string }) {
  return Buffer.from(JSON.stringify([row.archivedAt.toISOString(), row.id])).toString('base64url');
}

function decodeCursor(cursor: string): { archivedAt: Date; id: string } {
  try {
    const [at, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown[];
    const archivedAt = new Date(String(at));
    if (typeof id !== 'string' || Number.isNaN(archivedAt.getTime())) throw new Error('bad');
    return { archivedAt, id };
  } catch {
    throw new ApiError(400, 'VALIDATION_FAILED', '요청 형식이 올바르지 않습니다: cursor');
  }
}

function place(gridId: string, placeName: string | null) {
  const district = placeOfGrid(gridId);
  return { placeName: placeName ?? district?.name ?? null, region: district?.region ?? null };
}

/**
 * 개인 보관함(아카이브) 목록. 본인 데이터만 돌려주며, 공개 메모 API와 따로 둡니다.
 * 최신 보관순이고, 정확한 작성 시각 대신 날짜만 줍니다.
 */
export function createArchiveService({ db, now }: Deps) {
  return {
    async list(userId: string, query: ArchiveListQuery): Promise<ArchivePage> {
      const at = now();
      const cursor = query.cursor ? decodeCursor(query.cursor) : null;

      const rows = await db
        .select({
          id: archiveItems.id,
          kind: archiveItems.kind,
          sourceMemoId: archiveItems.sourceMemoId,
          body: archiveItems.body,
          gridId: archiveItems.gridId,
          placeName: archiveItems.placeName,
          authorNickname: archiveItems.authorNickname,
          mine: archiveItems.mine,
          memoDate: archiveItems.memoDate,
          archivedAt: archiveItems.archivedAt,
          expiresAt: memos.expiresAt,
          hiddenAt: memos.hiddenAt,
          memoGridId: memos.gridId,
          publishedAt: memos.publishedAt,
          editedAt: memos.editedAt,
        })
        .from(archiveItems)
        .leftJoin(memos, eq(memos.id, archiveItems.sourceMemoId))
        .where(
          and(
            eq(archiveItems.ownerId, userId),
            eq(archiveItems.kind, query.kind),
            cursor
              ? or(
                  lt(archiveItems.archivedAt, cursor.archivedAt),
                  and(
                    eq(archiveItems.archivedAt, cursor.archivedAt),
                    lt(archiveItems.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(archiveItems.archivedAt), desc(archiveItems.id))
        .limit(query.limit + 1);

      const page = rows.slice(0, query.limit);
      const isLive = (row: (typeof rows)[number]) =>
        row.sourceMemoId !== null &&
        row.expiresAt !== null &&
        row.expiresAt > at &&
        row.hiddenAt === null &&
        row.memoGridId !== null;

      // 공개 중인 내 메모만 답장·반응 수와 수정본 검토 여부를 붙입니다 (공개가 끝나면 답장·반응은 지워짐).
      const liveOwn = page.filter((row) => row.kind === 'own' && isLive(row));
      const liveOwnIds = liveOwn.map((row) => row.sourceMemoId!);
      const replyCounts = new Map<string, number>();
      const reactionCounts = new Map<string, number>();
      const editsInReview = new Set<string>();
      if (liveOwnIds.length > 0) {
        const replyRows = await db
          .select({ memoId: replies.memoId, count: count() })
          .from(replies)
          .where(and(inArray(replies.memoId, liveOwnIds), isNull(replies.hiddenAt)))
          .groupBy(replies.memoId);
        for (const row of replyRows) replyCounts.set(row.memoId, row.count);
        const reactionRows = await db
          .select({ memoId: reactions.memoId, count: count() })
          .from(reactions)
          .where(inArray(reactions.memoId, liveOwnIds))
          .groupBy(reactions.memoId);
        for (const row of reactionRows) reactionCounts.set(row.memoId, row.count);

        // 보류된 수정본은 review_queue에 kind = memo_edit로 따로 쌓이고, 내 보관함 복사본은
        // 수정이 공개될 때만 바뀝니다. 그래서 작성자에게 수정본이 검토 중임을 따로 알려 줍니다.
        // 그 뒤에 다른 수정이 공개됐다면 예전 수정본은 대체된 것이므로 세지 않습니다.
        const lastChangedAt = new Map(
          liveOwn.map((row) => [row.sourceMemoId!, row.editedAt ?? row.publishedAt!]),
        );
        const heldEdits = await db
          .select({ memoId: reviewQueue.memoId, createdAt: reviewQueue.createdAt })
          .from(reviewQueue)
          .where(
            and(
              eq(reviewQueue.authorId, userId),
              eq(reviewQueue.kind, 'memo_edit'),
              inArray(reviewQueue.memoId, liveOwnIds),
              isNull(reviewQueue.resolvedAt),
            ),
          );
        for (const row of heldEdits) {
          if (row.memoId && row.createdAt >= lastChangedAt.get(row.memoId)!) {
            editsInReview.add(row.memoId);
          }
        }
      }

      const items: ArchiveItem[] = page.map((row) => {
        const live = isLive(row);
        const counted = row.kind === 'own' && live;
        return {
          id: row.id,
          kind: row.kind,
          memoId: live ? row.sourceMemoId : null,
          body: row.body,
          ...place(row.gridId, row.placeName),
          date: row.memoDate,
          status: live ? 'live' : 'ended',
          expiresAt: live ? row.expiresAt!.toISOString() : null,
          replyCount: counted ? (replyCounts.get(row.sourceMemoId!) ?? 0) : null,
          reactionCount: counted ? (reactionCounts.get(row.sourceMemoId!) ?? 0) : null,
          authorNickname: row.authorNickname,
          mine: row.mine,
          editInReview: counted && editsInReview.has(row.sourceMemoId!),
        };
      });

      // 검토 중인 새 메모는 작성자 본인에게만, 첫 페이지 맨 위에 보여 줍니다. 검토 사유는 주지 않습니다.
      // 수정본(memo_edit)은 새 카드로 만들지 않고 위에서 원래 메모 카드에 editInReview로 표시합니다.
      if (query.kind === 'own' && !cursor) {
        const pending = await db
          .select({
            id: reviewQueue.id,
            body: reviewQueue.body,
            gridId: reviewQueue.gridId,
            createdAt: reviewQueue.createdAt,
          })
          .from(reviewQueue)
          .where(
            and(
              eq(reviewQueue.authorId, userId),
              eq(reviewQueue.kind, 'memo'),
              isNull(reviewQueue.resolvedAt),
            ),
          )
          .orderBy(desc(reviewQueue.createdAt));
        items.unshift(
          ...pending.map((row): ArchiveItem => ({
            id: row.id,
            kind: 'own',
            memoId: null,
            body: row.body,
            ...place(row.gridId, null),
            date: displayDate(row.createdAt),
            status: 'review',
            expiresAt: null,
            replyCount: null,
            reactionCount: null,
            authorNickname: null,
            mine: true,
            editInReview: false,
          })),
        );
      }

      const last = page.at(-1);
      return {
        items,
        nextCursor: rows.length > query.limit && last ? encodeCursor(last) : null,
      };
    },
  };
}

export type ArchiveService = ReturnType<typeof createArchiveService>;
