import { archivePageSchema, cellOf, gridIdOf } from '@echo/shared';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

import { memos } from '../db/schema';
import { runCleanup } from '../jobs/cleanup';
import { placeOfGrid } from '../places/district';
import { BASE_GRID_ID, closeDb, createHarness, HERE, HOUR, withRollback } from '../test/harness';

afterAll(closeDb);

describe('구 이름 (임시 장소)', () => {
  it('격자 가운데가 속한 시·군·구와 시·도를 찾는다', () => {
    // 테스트 격자는 서울시청 근처. 단순화한 경계라 구 경계 근처는 이웃 구가 나올 수 있습니다.
    expect(placeOfGrid(BASE_GRID_ID)).toEqual({
      name: expect.stringMatching(/(중|종로)구$/),
      region: 'seoul',
    });
    // 춘천 시내 → 구가 없는 시
    const cell = cellOf({ latitude: 37.8813, longitude: 127.7298 });
    const chuncheon = gridIdOf(cell.column, cell.row);
    expect(placeOfGrid(chuncheon)).toEqual({
      name: '춘천시',
      region: 'gangwon',
    });
  });

  it('형식이 맞지 않는 격자 ID는 null', () => {
    expect(placeOfGrid('nope')).toBeNull();
  });
});

describe('아카이브 목록', () => {
  it('내 메모는 공개되면 자동 보관되고, 공개가 끝나도 나에게 남는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const memoId = (await author.createMemo('3층 창가 자리 비었어요')).body.data.memo.id;
      const reader = await h.login();
      await reader.reply(memoId, '고마워요');
      await reader.put(`/memos/${memoId}/reaction`, { location: HERE, kind: 'paw', active: true });

      const live = archivePageSchema.parse((await author.get('/me/archive?kind=own')).body.data);
      expect(live.items).toHaveLength(1);
      expect(live.items[0]).toMatchObject({
        kind: 'own',
        memoId,
        body: '3층 창가 자리 비었어요',
        placeName: placeOfGrid(BASE_GRID_ID)!.name,
        region: 'seoul',
        date: '2026-11-07',
        status: 'live',
        replyCount: 1,
        reactionCount: 1,
        mine: true,
      });
      expect(live.items[0]!.expiresAt).not.toBeNull();

      // 시계를 하루 넘기면 로그인 토큰도 만료되므로 메모의 만료 시각을 직접 앞당깁니다.
      await db
        .update(memos)
        .set({ expiresAt: new Date(h.clock.now().getTime() - HOUR) })
        .where(eq(memos.id, memoId));
      await runCleanup(db, h.clock.now());
      const ended = archivePageSchema.parse((await author.get('/me/archive?kind=own')).body.data);
      expect(ended.items[0]).toMatchObject({
        memoId: null,
        status: 'ended',
        expiresAt: null,
        replyCount: null,
        reactionCount: null,
        body: '3층 창가 자리 비었어요',
      });

      // 다른 사람의 보관함에는 없다
      expect((await reader.get('/me/archive?kind=own')).body.data.items).toHaveLength(0);
    }));

  it('검토 중인 내 메모는 작성자에게만 맨 위에 보이고 검토 사유는 주지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      await author.createMemo('먼저 공개된 메모');
      h.clock.advance(61 * 1000);
      h.moderation.set({ verdict: 'hold', categories: ['spam'] });
      await author.createMemo('검토 중인 메모', HERE, randomUUID());

      const page = archivePageSchema.parse((await author.get('/me/archive?kind=own')).body.data);
      expect(page.items.map((item) => item.status)).toEqual(['review', 'live']);
      expect(page.items[0]).toMatchObject({ body: '검토 중인 메모', memoId: null });
      expect(JSON.stringify(page)).not.toContain('spam');

      const other = await h.login();
      expect((await other.get('/me/archive?kind=own')).body.data.items).toHaveLength(0);
    }));

  it('수정본이 검토 중이면 새 카드 없이 원래 메모 카드에 작성자에게만 표시한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const memoId = (await author.createMemo('원래 내용')).body.data.memo.id;
      const reader = await h.login();
      await reader.put(`/memos/${memoId}/scrap`, { location: HERE });

      h.moderation.set({ verdict: 'hold', categories: ['spam'] });
      expect((await author.patch(`/memos/${memoId}`, { body: '보류될 수정본' })).status).toBe(202);

      const held = archivePageSchema.parse((await author.get('/me/archive?kind=own')).body.data);
      expect(held.items).toHaveLength(1);
      expect(held.items[0]).toMatchObject({
        memoId,
        body: '원래 내용',
        status: 'live',
        editInReview: true,
      });
      expect(JSON.stringify(held)).not.toContain('보류될 수정본');
      expect(JSON.stringify(held)).not.toContain('spam');

      // 다른 사람의 스크랩에는 표시하지 않는다
      const scraps = archivePageSchema.parse(
        (await reader.get('/me/archive?kind=scrap')).body.data,
      );
      expect(scraps.items[0]).toMatchObject({ body: '원래 내용', editInReview: false });

      // 그 뒤 다른 수정이 공개되면 예전 수정본은 대체되어 표시하지 않는다
      h.clock.advance(1000);
      h.moderation.set({ verdict: 'publish' });
      expect((await author.patch(`/memos/${memoId}`, { body: '공개된 수정본' })).status).toBe(200);
      const edited = archivePageSchema.parse((await author.get('/me/archive?kind=own')).body.data);
      expect(edited.items[0]).toMatchObject({ body: '공개된 수정본', editInReview: false });
    }));

  it('스크랩은 최신 보관순으로 원본 작성자 닉네임과 함께 보여 준다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      const first = (await author.createMemo('첫 메모')).body.data.memo;
      h.clock.advance(61 * 1000);
      const second = (await author.createMemo('둘째 메모')).body.data.memo;
      const reader = await h.login();
      await reader.put(`/memos/${second.id}/scrap`, { location: HERE });
      h.clock.advance(1000);
      await reader.put(`/memos/${first.id}/scrap`, { location: HERE });

      const page = archivePageSchema.parse((await reader.get('/me/archive?kind=scrap')).body.data);
      expect(page.items.map((item) => item.body)).toEqual(['첫 메모', '둘째 메모']);
      expect(page.items[0]).toMatchObject({
        kind: 'scrap',
        authorNickname: first.nickname,
        mine: false,
        status: 'live',
        replyCount: null,
      });
    }));

  it('커서로 다음 페이지를 이어서 준다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const author = await h.login();
      for (const body of ['하나', '둘', '셋']) {
        await author.createMemo(body);
        h.clock.advance(61 * 1000);
      }
      const first = (await author.get('/me/archive?kind=own&limit=2')).body.data;
      expect(first.items.map((item: { body: string }) => item.body)).toEqual(['셋', '둘']);
      const next = await author.get(
        `/me/archive?kind=own&limit=2&cursor=${encodeURIComponent(first.nextCursor)}`,
      );
      expect(next.body.data.items.map((item: { body: string }) => item.body)).toEqual(['하나']);
      expect(next.body.data.nextCursor).toBeNull();
    }));

  it('종류가 없거나 잘못되면 400', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      expect((await user.get('/me/archive')).status).toBe(400);
      expect((await user.get('/me/archive?kind=own&cursor=bad')).status).toBe(400);
    }));
});
