import { memoSchema, nearbyResponseSchema } from '@echo/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

import {
  BASE_GRID_ID,
  closeDb,
  createHarness,
  FAR_AWAY,
  HERE,
  NEXT_CELL,
  withRollback,
} from '../test/harness';
import { createQuestionService } from './service';

afterAll(closeDb);

describe('물음표 핀', () => {
  it('주변 조회에 질문을 거리와 관계없이 모두 주고, 내가 있는 격자의 질문만 답할 수 있다고 표시한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const questions = createQuestionService({ db, now: h.clock.now });
      const here = await questions.upsert({
        place: { gridId: BASE_GRID_ID },
        placeName: '학생식당',
        body: '오늘의 추천 학식 메뉴는?',
      });
      const user = await h.login();

      const res = await user.post('/memos/nearby', { location: HERE });
      const data = nearbyResponseSchema.parse(res.body.data);
      expect(data.questions).toEqual([
        expect.objectContaining({
          id: here.id,
          gridId: BASE_GRID_ID,
          placeName: '학생식당',
          body: '오늘의 추천 학식 메뉴는?',
          accessible: true,
        }),
      ]);

      const next = await user.post('/memos/nearby', { location: NEXT_CELL });
      expect(next.body.data.questions[0].accessible).toBe(false);
      // 물음표 핀은 멀리 있어도 보이고, 답하기만 막힙니다.
      const far = await user.post('/memos/nearby', { location: FAR_AWAY });
      expect(far.body.data.questions).toHaveLength(1);
      expect(far.body.data.questions[0].accessible).toBe(false);
    }));

  it('질문마다 답 메모 수와 최신 답 3개를 거리와 관계없이 준다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const questions = createQuestionService({ db, now: h.clock.now });
      const question = await questions.upsert({
        place: { gridId: BASE_GRID_ID },
        placeName: '학생식당',
        body: '오늘 학식 메뉴는?',
      });
      for (const body of ['돈까스', '김치찌개', '비빔밥', '라면']) {
        const author = await h.login();
        await author.createMemo(body, HERE, randomUUID(), { questionId: question.id });
        h.clock.advance(1000);
      }
      // 질문에 답하지 않은 같은 칸의 메모는 세지 않습니다.
      await (await h.login()).createMemo('그냥 메모', HERE, randomUUID());

      const viewer = await h.login();
      const far = await viewer.post('/memos/nearby', { location: FAR_AWAY });
      const [shown] = nearbyResponseSchema.parse(far.body.data).questions;
      expect(shown!.accessible).toBe(false);
      expect(shown!.answerCount).toBe(4);
      expect(shown!.answers.map((answer) => answer.body)).toEqual(['라면', '비빔밥', '김치찌개']);
      // 칸 밖에서는 여전히 메모 목록을 열 수 없습니다.
      const list = await viewer.post('/memos/in-cell', {
        gridId: BASE_GRID_ID,
        location: FAR_AWAY,
      });
      expect(list.status).toBe(403);
    }));

  it('질문에 답한 메모는 질문과 함께 공개되고, 질문이 지워져도 메모는 남는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const questions = createQuestionService({ db, now: h.clock.now });
      const question = await questions.upsert({
        place: { gridId: BASE_GRID_ID },
        placeName: '도서관',
        body: '오늘 추천하는 도서는?',
      });
      const user = await h.login();

      const res = await user.createMemo('데미안 다시 읽는 중', HERE, randomUUID(), {
        questionId: question.id,
      });
      expect(res.status).toBe(201);
      const memo = memoSchema.parse(res.body.data.memo);
      expect(memo.question).toEqual({
        id: question.id,
        placeName: '도서관',
        body: '오늘 추천하는 도서는?',
      });

      expect(await questions.remove(question.id)).toBe(true);
      const list = await user.post('/memos/in-cell', { gridId: BASE_GRID_ID, location: HERE });
      expect(list.body.data.items).toHaveLength(1);
      expect(list.body.data.items[0].question).toBeNull();
    }));

  it('질문이 있는 격자 밖에서 답하거나, 없는 질문에 답하면 거절한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const questions = createQuestionService({ db, now: h.clock.now });
      const question = await questions.upsert({
        place: { gridId: BASE_GRID_ID },
        placeName: '학생회관',
        body: '지름길 꿀팁은?',
      });
      const user = await h.login();

      const away = await user.createMemo('여기서 답하기', NEXT_CELL, randomUUID(), {
        questionId: question.id,
      });
      expect(away.status).toBe(403);
      expect(away.body.error.code).toBe('LOCATION_OUT_OF_RANGE');

      const missing = await user.createMemo('없는 질문', HERE, randomUUID(), {
        questionId: randomUUID(),
      });
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('QUESTION_NOT_FOUND');
    }));

  it('한 격자에는 질문을 하나만 두고, 다시 등록하면 바꾼다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const questions = createQuestionService({ db, now: h.clock.now });
      const first = await questions.upsert({
        place: { gridId: BASE_GRID_ID },
        placeName: '도서관',
        body: '시험 기간 나만의 공부 루틴은?',
      });
      const second = await questions.upsert({
        place: { gridId: BASE_GRID_ID },
        placeName: '도서관',
        body: '오늘 추천하는 도서는?',
      });
      expect(second.id).toBe(first.id);
      expect(await questions.list()).toEqual([
        expect.objectContaining({ body: '오늘 추천하는 도서는?' }),
      ]);
      await expect(
        questions.upsert({ place: { gridId: 'bad' }, placeName: '도서관', body: '질문' }),
      ).rejects.toThrow();
    }));
});
