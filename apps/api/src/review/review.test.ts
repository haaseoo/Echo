import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';

import { archiveItems, memos, notifications, replies, reviewQueue } from '../db/schema';
import {
  closeDb,
  createHarness,
  DAY,
  HOUR,
  MINUTE,
  withRollback,
  type Harness,
} from '../test/harness';
import { createReviewService } from './service';

afterAll(closeDb);

function setup(db: Harness['db']) {
  const h = createHarness(db);
  const review = createReviewService({ db, now: h.clock.now });
  return { h, review };
}

async function openItems(db: Harness['db']) {
  return db.select().from(reviewQueue).orderBy(reviewQueue.createdAt);
}

const authorNotices = async (db: Harness['db']) =>
  (await db.select().from(notifications))
    .filter((row) => row.type.startsWith('review_'))
    .map((row) => row.type);

describe('보류된 메모 승인', () => {
  it('승인하면 승인 시각부터 24시간 공개하고 내 보관함에 넣는다', () =>
    withRollback(async (db) => {
      const { h, review } = setup(db);
      const user = await h.login();
      h.moderation.set({ verdict: 'hold' });
      expect((await user.createMemo('보류된 메모')).status).toBe(202);
      const [item] = await openItems(db);

      h.clock.advance(5 * HOUR);
      expect((await review.list()).map((row) => row.id)).toEqual([item!.id]);
      const result = await review.approve(item!.id);
      expect(result.resolution).toBe('approved');

      const [memo] = await db.select().from(memos).where(eq(memos.id, result.memoId!));
      expect(memo).toMatchObject({ body: '보류된 메모', gridId: item!.gridId });
      expect(memo!.publishedAt).toEqual(h.clock.now());
      expect(memo!.expiresAt.getTime()).toBe(h.clock.now().getTime() + DAY);
      expect(await db.select().from(archiveItems)).toHaveLength(1);
      expect(await review.list()).toHaveLength(0);
      expect(await authorNotices(db)).toEqual(['review_approved']);
    }));

  it('반려하면 공개하지 않고, 처리한 항목은 다시 처리할 수 없다', () =>
    withRollback(async (db) => {
      const { h, review } = setup(db);
      const user = await h.login();
      h.moderation.set({ verdict: 'hold' });
      await user.createMemo('반려될 메모');
      const [item] = await openItems(db);

      expect(await review.reject(item!.id)).toEqual({ resolution: 'rejected' });
      expect(await db.select().from(memos)).toHaveLength(0);
      expect(await authorNotices(db)).toEqual(['review_rejected']);
      await expect(review.approve(item!.id)).rejects.toMatchObject({ code: 'REVIEW_RESOLVED' });
    }));

  it('없는 ID와 형식이 틀린 ID는 찾을 수 없다고 한다', () =>
    withRollback(async (db) => {
      const { review } = setup(db);
      await expect(review.approve('not-a-uuid')).rejects.toMatchObject({
        code: 'REVIEW_NOT_FOUND',
      });
      await expect(review.reject('0190a0a0-0000-7000-8000-000000000000')).rejects.toMatchObject({
        code: 'REVIEW_NOT_FOUND',
      });
    }));

  it('작성자가 탈퇴했으면 공개하지 않고 닫는다', () =>
    withRollback(async (db) => {
      const { h, review } = setup(db);
      const user = await h.login();
      h.moderation.set({ verdict: 'hold' });
      await user.createMemo('탈퇴 전 메모');
      await user.delete('/me');
      const [item] = await openItems(db);

      expect((await review.approve(item!.id)).resolution).toBe('stale');
      expect(await db.select().from(memos)).toHaveLength(0);
    }));
});

describe('보류된 답장 승인', () => {
  async function heldReply(h: Harness) {
    const author = await h.login();
    const memoId = (await author.createMemo('원본')).body.data.memo.id as string;
    const reader = await h.login();
    h.moderation.set({ verdict: 'hold' });
    expect((await reader.reply(memoId, '보류된 답장')).status).toBe(202);
    h.moderation.set({ verdict: 'publish' });
    const [item] = await openItems(h.db);
    return { memoId, item: item! };
  }

  it('승인하면 답장을 공개하지만 원본의 공개 시간은 늘리지 않는다', () =>
    withRollback(async (db) => {
      const { h, review } = setup(db);
      const { memoId, item } = await heldReply(h);
      const [before] = await db.select().from(memos).where(eq(memos.id, memoId));

      h.clock.advance(HOUR);
      expect(await review.approve(item.id)).toEqual({ resolution: 'approved', memoId });

      const [reply] = await db.select().from(replies).where(eq(replies.memoId, memoId));
      expect(reply).toMatchObject({ body: '보류된 답장' });
      const [after] = await db.select().from(memos).where(eq(memos.id, memoId));
      expect(after!.expiresAt).toEqual(before!.expiresAt);
      // 원본 작성자에게 답장 알림, 답장 작성자에게 승인 알림
      const types = (await db.select().from(notifications)).map((row) => row.type).sort();
      expect(types).toEqual(['reply_published', 'review_approved']);
    }));

  it('원본이 만료된 뒤에 승인하면 공개하지 않고 닫는다', () =>
    withRollback(async (db) => {
      const { h, review } = setup(db);
      const { memoId, item } = await heldReply(h);

      h.clock.advance(DAY);
      expect((await review.approve(item.id)).resolution).toBe('stale');
      expect(await db.select().from(replies).where(eq(replies.memoId, memoId))).toHaveLength(0);
      expect(await authorNotices(db)).toEqual(['review_rejected']);
    }));
});

describe('보류된 수정본 승인', () => {
  async function memoWithHeldEdits(h: Harness, bodies: string[]) {
    const user = await h.login();
    const memoId = (await user.createMemo('원본')).body.data.memo.id as string;
    h.moderation.set({ verdict: 'hold' });
    for (const body of bodies) {
      h.clock.advance(MINUTE);
      expect((await user.patch(`/memos/${memoId}`, { body })).status).toBe(202);
    }
    h.moderation.set({ verdict: 'publish' });
    return { user, memoId, items: await openItems(h.db) };
  }

  const bodyOf = async (db: Harness['db'], memoId: string) =>
    (await db.select().from(memos).where(eq(memos.id, memoId)))[0]!.body;

  it('승인하면 본문과 내 보관함 복사본을 바꾸고 더 오래된 수정본은 닫는다', () =>
    withRollback(async (db) => {
      const { h, review } = setup(db);
      const { memoId, items } = await memoWithHeldEdits(h, ['수정 1', '수정 2']);

      expect((await review.approve(items[1]!.id)).resolution).toBe('approved');
      expect(await bodyOf(db, memoId)).toBe('수정 2');
      const [own] = await db.select().from(archiveItems);
      expect(own!.body).toBe('수정 2');
      expect((await openItems(db)).map((row) => row.resolution)).toEqual([
        'superseded',
        'approved',
      ]);
    }));

  it('더 새 수정본이 보류 중이면 예전 수정본은 대체된 것으로 닫는다', () =>
    withRollback(async (db) => {
      const { h, review } = setup(db);
      const { memoId, items } = await memoWithHeldEdits(h, ['수정 1', '수정 2']);

      expect((await review.approve(items[0]!.id)).resolution).toBe('superseded');
      expect(await bodyOf(db, memoId)).toBe('원본');
      expect(await authorNotices(db)).toEqual([]);
    }));

  it('보류된 뒤 다른 수정이 바로 공개됐으면 대체된 것으로 닫는다', () =>
    withRollback(async (db) => {
      const { h, review } = setup(db);
      const { user, memoId, items } = await memoWithHeldEdits(h, ['보류된 수정']);
      h.clock.advance(MINUTE);
      expect((await user.patch(`/memos/${memoId}`, { body: '바로 공개된 수정' })).status).toBe(200);

      expect((await review.approve(items[0]!.id)).resolution).toBe('superseded');
      expect(await bodyOf(db, memoId)).toBe('바로 공개된 수정');
    }));
});
