import { memoThreadSchema, replySchema } from '@echo/shared';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

import {
  archiveItems,
  memos,
  notifications,
  reactions,
  replies,
  reviewQueue,
  users,
} from '../db/schema';
import { runCleanup } from '../jobs/cleanup';
import {
  closeDb,
  createHarness,
  FAR_AWAY,
  HERE,
  HOUR,
  NEXT_CELL,
  withRollback,
  type Harness,
} from '../test/harness';

afterAll(closeDb);

/** 스크랩한 항목만 (내 메모는 공개될 때 own으로 자동 보관되므로 따로 셉니다) */
const scraps = (db: Harness['db']) =>
  db.select().from(archiveItems).where(eq(archiveItems.kind, 'scrap'));

async function seed(h: Harness) {
  const author = await h.login();
  const memoId = (await author.createMemo('원본 메모')).body.data.memo.id as string;
  return { author, memoId };
}

describe('답장', () => {
  it('같은 격자에서 답장하면 공개되고, 스레드 닉네임을 만들어 재사용한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { author, memoId } = await seed(h);
      const reader = await h.login();

      const first = await reader.reply(memoId, '  좋은 정보 고마워요  ');
      expect(first.status).toBe(201);
      const reply = replySchema.strict().parse(first.body.data.reply);
      expect(reply).toMatchObject({
        body: '좋은 정보 고마워요',
        isMine: true,
        isAuthor: false,
        parent: null,
      });
      expect(h.moderation.calls.at(-1)).toMatchObject({ subject: 'reply', context: '원본 메모' });

      const second = await reader.reply(memoId, '한 번 더');
      expect(second.body.data.reply.nickname).toBe(reply.nickname);

      const byAuthor = await author.reply(memoId, '작성자 답장');
      expect(byAuthor.body.data.reply.isAuthor).toBe(true);
      expect(byAuthor.body.data.reply.nickname).not.toBe(reply.nickname);
    }));

  it('답장의 답장은 같은 스레드의 답장만 가리키고 대상 요약을 보여 준다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const other = await seed(h);
      const reader = await h.login();
      const parentId = (await reader.reply(memoId, '가'.repeat(30))).body.data.reply.id;

      const child = await reader.reply(memoId, '대답', { location: HERE, parentReplyId: parentId });
      expect(child.status).toBe(201);
      expect(child.body.data.reply.parent).toMatchObject({
        id: parentId,
        excerpt: `${'가'.repeat(20)}…`,
      });
      expect(h.moderation.calls.at(-1)!.context).toBe('가'.repeat(30));

      const cross = await reader.reply(other.memoId, '다른 스레드', {
        location: HERE,
        parentReplyId: parentId,
      });
      expect(cross.status).toBe(404);
      expect(cross.body.error.code).toBe('REPLY_NOT_FOUND');
    }));

  it('첫 답장은 같은 격자에서만, 이후에는 위치 없이도 읽고 답장할 수 있다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();

      for (const extra of [{ location: NEXT_CELL }, { location: FAR_AWAY }, {}]) {
        const res = await reader.reply(memoId, '밖에서', extra);
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('LOCATION_OUT_OF_RANGE');
      }
      expect((await reader.post(`/memos/${memoId}/thread`, {})).status).toBe(403);

      expect((await reader.reply(memoId, '안에서')).status).toBe(201);
      expect((await reader.reply(memoId, '알림으로 재진입', {})).status).toBe(201);
      const thread = await reader.post(`/memos/${memoId}/thread`, { location: FAR_AWAY });
      expect(thread.status).toBe(200);
    }));

  it('공개될 때마다 공개 시간을 3시간 늘리고, 최대 72시간을 넘지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const expiresAt = async () =>
        (await db.select().from(memos).where(eq(memos.id, memoId)))[0]!.expiresAt.getTime();
      const start = await expiresAt();
      const reader = await h.login();

      const res = await reader.reply(memoId, '연장');
      expect(new Date(res.body.data.expiresAt).getTime()).toBe(start + 3 * HOUR);
      expect(await expiresAt()).toBe(start + 3 * HOUR);

      h.moderation.set({ verdict: 'hold' });
      expect((await reader.reply(memoId, '보류')).status).toBe(202);
      expect(await expiresAt()).toBe(start + 3 * HOUR);
      expect(await db.select().from(reviewQueue)).toHaveLength(1);

      h.moderation.set({ verdict: 'publish' });
      for (let i = 0; i < 20; i += 1) await reader.reply(memoId, `연장 ${i}`);
      expect(await expiresAt()).toBe(start - 24 * HOUR + 72 * HOUR);
    }));

  it('보류·차단된 답장은 공개하지 않고 참여자로 등록하지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();

      h.moderation.set({ verdict: 'block', categories: ['harassment'] });
      const blocked = await reader.reply(memoId, '나쁜 말');
      expect(blocked.status).toBe(422);
      expect(blocked.body.error.code).toBe('MODERATION_BLOCKED');
      expect(await db.select().from(replies)).toHaveLength(0);
      // 참여자가 아니므로 위치 없이는 열 수 없습니다.
      expect((await reader.post(`/memos/${memoId}/thread`, {})).status).toBe(403);
    }));

  it('같은 Idempotency-Key는 한 번만 공개한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();
      const key = randomUUID();
      const first = await reader.reply(memoId, '한 번', { location: HERE }, key);
      const again = await reader.reply(memoId, '한 번', { location: HERE }, key);
      expect(again.body).toEqual(first.body);
      expect(await db.select().from(replies)).toHaveLength(1);
    }));

  it('만료된 메모에는 답장할 수 없다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      h.clock.advance(24 * HOUR);
      const reader = await h.login();
      const res = await reader.reply(memoId, '늦은 답장');
      expect(res.status).toBe(410);
      expect(res.body.error.code).toBe('MEMO_GONE');
    }));

  it('원본 작성자와 대상 답장 작성자에게 알림을 저장하고, 알림을 끈 사용자는 제외한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { author, memoId } = await seed(h);
      const first = await h.login();
      const parentId = (await first.reply(memoId, '첫 답장')).body.data.reply.id;
      const second = await h.login();
      await second.reply(memoId, '대답', { location: HERE, parentReplyId: parentId });

      const saved = await db
        .select()
        .from(notifications)
        .where(eq(notifications.type, 'reply_published'));
      // 첫 답장 → 작성자, 대답 → 작성자 + 첫 답장 작성자
      expect(saved).toHaveLength(3);
      expect(JSON.stringify(saved)).not.toContain('대답');

      await db.update(users).set({ notifyReplies: false });
      await author.reply(memoId, '작성자 답장');
      expect(
        await db.select().from(notifications).where(eq(notifications.type, 'reply_published')),
      ).toHaveLength(3);
    }));
});

describe('상세와 답장 목록', () => {
  it('미리보기는 오래된 순으로 5개, 나머지는 이어서 조회한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();
      for (let i = 1; i <= 7; i += 1) {
        await reader.reply(memoId, `답장 ${i}`);
        h.clock.advance(1000);
      }

      const res = await reader.post(`/memos/${memoId}/thread`, { location: HERE });
      const thread = memoThreadSchema.parse(res.body.data);
      expect(thread.memo.body).toBe('원본 메모');
      expect(thread.replyCount).toBe(7);
      expect(thread.replies.items.map((reply) => reply.body)).toEqual([
        '답장 1',
        '답장 2',
        '답장 3',
        '답장 4',
        '답장 5',
      ]);

      const rest = await reader.post(`/memos/${memoId}/replies/list`, {
        location: HERE,
        cursor: thread.replies.nextCursor,
      });
      expect(rest.body.data.items.map((reply: { body: string }) => reply.body)).toEqual([
        '답장 6',
        '답장 7',
      ]);
      expect(rest.body.data.nextCursor).toBeNull();
    }));
});

describe('답장 삭제', () => {
  it('내 답장만 지울 수 있고, 지운 답장에 달린 답장은 남는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();
      const other = await h.login();
      const parentId = (await reader.reply(memoId, '지울 답장')).body.data.reply.id as string;
      await other.reply(memoId, '대댓글', { location: HERE, parentReplyId: parentId });

      const forbidden = await other.delete(`/memos/${memoId}/replies/${parentId}`);
      expect(forbidden.status).toBe(403);

      const removed = await reader.delete(`/memos/${memoId}/replies/${parentId}`);
      expect(removed.status).toBe(204);

      const res = await reader.post(`/memos/${memoId}/thread`, { location: HERE });
      const thread = memoThreadSchema.parse(res.body.data);
      expect(thread.replyCount).toBe(1);
      expect(thread.replies.items).toHaveLength(1);
      expect(thread.replies.items[0]).toMatchObject({
        body: '대댓글',
        parent: { id: parentId, excerpt: '볼 수 없는 답장이에요.' },
      });

      const again = await reader.delete(`/memos/${memoId}/replies/${parentId}`);
      expect(again.status).toBe(404);
      expect(again.body.error.code).toBe('REPLY_NOT_FOUND');
    }));
});

describe('반응', () => {
  it('종류마다 따로 켜고 끄며, 한 사람이 세 종류를 모두 남길 수 있다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { author, memoId } = await seed(h);
      const reader = await h.login();
      const react = (user: typeof reader, kind: string, active: boolean) =>
        user.put(`/memos/${memoId}/reaction`, { location: HERE, kind, active });

      expect((await react(reader, 'hug_heart', true)).body.data).toEqual({
        counts: { hug_heart: 1, paw: 0, rose: 0 },
        mine: ['hug_heart'],
      });
      // 같은 요청을 다시 보내도 한 번만 셉니다.
      await react(reader, 'hug_heart', true);
      expect((await react(author, 'hug_heart', true)).body.data.counts.hug_heart).toBe(2);

      await react(reader, 'rose', true);
      expect((await react(reader, 'paw', true)).body.data).toEqual({
        counts: { hug_heart: 2, paw: 1, rose: 1 },
        mine: ['hug_heart', 'paw', 'rose'],
      });
      expect((await react(reader, 'hug_heart', false)).body.data).toEqual({
        counts: { hug_heart: 1, paw: 1, rose: 1 },
        mine: ['paw', 'rose'],
      });
      expect((await react(reader, 'cookie', true)).status).toBe(400);
      expect(
        (await reader.put(`/memos/${memoId}/reaction`, { location: HERE, kind: null })).status,
      ).toBe(400);
    }));

  it('격자 밖에서는 반응할 수 없다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();
      const res = await reader.put(`/memos/${memoId}/reaction`, {
        location: NEXT_CELL,
        kind: 'rose',
        active: true,
      });
      expect(res.status).toBe(403);
    }));
});

describe('만료 정리', () => {
  it('만료된 메모의 답장과 반응을 삭제한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();
      const parentId = (await reader.reply(memoId, '답장')).body.data.reply.id;
      await reader.reply(memoId, '대답', { location: HERE, parentReplyId: parentId });
      await reader.put(`/memos/${memoId}/reaction`, { location: HERE, kind: 'paw', active: true });

      await runCleanup(db, h.clock.now());
      expect(await db.select().from(replies)).toHaveLength(2);

      h.clock.advance(30 * HOUR);
      await runCleanup(db, h.clock.now());
      expect(await db.select().from(replies)).toHaveLength(0);
      expect(await db.select().from(reactions)).toHaveLength(0);
      expect(await db.select().from(memos)).toHaveLength(1);
    }));
});

describe('스크랩', () => {
  it('스크랩 허용된 다른 사람 메모를 보관하고, 원본이 정리되어도 남는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();

      const res = await reader.put(`/memos/${memoId}/scrap`, { location: HERE });
      expect(res.body.data).toEqual({ scrapped: true });
      await reader.put(`/memos/${memoId}/scrap`, { location: HERE });
      expect(await scraps(db)).toHaveLength(1);
      const thread = await reader.post(`/memos/${memoId}/thread`, { location: HERE });
      expect(thread.body.data.scrapped).toBe(true);

      h.clock.advance(24 * HOUR + 8 * 24 * HOUR);
      await runCleanup(db, h.clock.now());
      const [item] = await scraps(db);
      expect(item).toMatchObject({
        body: '원본 메모',
        sourceMemoId: null,
        kind: 'scrap',
        mine: false,
      });
      expect(item!.authorNickname).toBeTruthy();
    }));

  it('스크랩을 취소할 수 있다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const { memoId } = await seed(h);
      const reader = await h.login();
      await reader.put(`/memos/${memoId}/scrap`, { location: HERE });
      const res = await reader.delete(`/memos/${memoId}/scrap`);
      expect(res.body.data).toEqual({ scrapped: false });
      expect(await scraps(db)).toHaveLength(0);
    }));

  it('스크랩 비허용 메모와 격자 밖에서는 보관하지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const closed = (
        await author.createMemo('비허용', HERE, randomUUID(), { scrapAllowed: false })
      ).body.data.memo.id;
      h.clock.advance(61 * 1000);
      const open = (await author.createMemo('허용')).body.data.memo.id;
      const reader = await h.login();

      const denied = await reader.put(`/memos/${closed}/scrap`, { location: HERE });
      expect(denied.status).toBe(403);
      expect(denied.body.error.code).toBe('SCRAP_NOT_ALLOWED');
      expect((await reader.put(`/memos/${open}/scrap`, { location: NEXT_CELL })).status).toBe(403);
      expect(await scraps(db)).toHaveLength(0);
    }));

  it('내 메모도 스크랩할 수 있고, 스크랩을 허용하지 않은 내 메모도 된다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const memoId = (
        await author.createMemo('내 메모', HERE, randomUUID(), { scrapAllowed: false })
      ).body.data.memo.id;

      const res = await author.put(`/memos/${memoId}/scrap`, { location: HERE });
      expect(res.body.data).toEqual({ scrapped: true });
      const [item] = await scraps(db);
      expect(item).toMatchObject({ mine: true, authorNickname: null });
      // 자동 보관(own)과 스크랩이 따로 있다
      expect(await db.select().from(archiveItems)).toHaveLength(2);
    }));
});
