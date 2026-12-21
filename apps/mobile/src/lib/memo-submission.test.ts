import { cellCenter, cellOf, type MemoWriteResult } from '@echo/shared';
import { describe, expect, it } from 'vitest';

import { ApiRequestError } from './api-client';
import { createSubmissionStore, type Draft } from './memo-submission';

const location = { latitude: 37.5665, longitude: 126.978, accuracy: 10 };
const draft: Draft = { body: '3층 창가 자리 비었어요', scrapAllowed: true };
const memo = {
  id: 'm1',
  body: draft.body,
  nickname: '조용한 수달',
  isMine: true,
  scrapAllowed: true,
  edited: false,
  createdDate: '2026-11-07',
  expiresAt: '2026-11-08T03:00:00.000Z',
  gridId: '9539_19520',
  question: null,
};

/** 응답을 직접 풀어 줄 수 있는 가짜 API */
function setup() {
  const calls: { body: string; key: string }[] = [];
  let resolveNext: ((result: MemoWriteResult) => void) | null = null;
  let rejectNext: ((error: unknown) => void) | null = null;
  let published = 0;
  let keySeq = 0;

  const store = createSubmissionStore({
    createMemo: (input, key) => {
      calls.push({ body: input.body, key });
      return new Promise((resolve, reject) => {
        resolveNext = resolve;
        rejectNext = reject;
      });
    },
    newRequestKey: () => `key-${++keySeq}`,
    onPublished: () => {
      published += 1;
    },
  });

  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    store,
    calls,
    publishedCount: () => published,
    async resolve(result: MemoWriteResult) {
      resolveNext!(result);
      await flush();
    },
    async reject(error: unknown) {
      rejectNext!(error);
      await flush();
    },
  };
}

describe('메모 게시 진행', () => {
  it('게시를 시작하면 바로 "게시 중"이 되고, 핀 위치는 정확한 위치가 아닌 격자 중심점이다', () => {
    const { store } = setup();
    expect(store.submit(draft, location)).toBe(true);
    expect(store.get()).toEqual({
      status: 'sending',
      draft,
      center: cellCenter(cellOf(location)),
      background: false,
    });
  });

  it('공개되면 지도에 알리고 공개 상태가 된다', async () => {
    const t = setup();
    t.store.submit(draft, location);
    await t.resolve({ status: 'published', memo });
    expect(t.store.get()).toMatchObject({ status: 'published', memoId: memo.id });
    expect(t.publishedCount()).toBe(1);
    expect(t.store.draftToEdit()).toBeNull();
  });

  it('보류되면 공개하지 않고 보류 상태로 안내한다', async () => {
    const t = setup();
    t.store.submit(draft, location);
    await t.resolve({ status: 'held' });
    expect(t.store.get()?.status).toBe('held');
    expect(t.publishedCount()).toBe(0);
  });

  it('차단되면 사유를 보여 주고 고쳐 쓸 수 있게 내용을 남긴다', async () => {
    const t = setup();
    t.store.submit(draft, location);
    await t.reject(
      new ApiRequestError(422, 'MODERATION_BLOCKED', '불가', undefined, ['personal_info']),
    );
    expect(t.store.get()).toMatchObject({ status: 'blocked', categories: ['personal_info'] });
    expect(t.store.draftToEdit()).toEqual(draft);
  });

  it('연결 오류는 같은 키로 다시 보낼 수 있다', async () => {
    const t = setup();
    t.store.submit(draft, location);
    await t.reject(new ApiRequestError(0, 'NETWORK', '연결 안 됨'));
    expect(t.store.get()).toMatchObject({ status: 'failed', retryable: true });

    expect(t.store.retry()).toBe(true);
    expect(t.calls.map((call) => call.key)).toEqual(['key-1', 'key-1']);
    await t.resolve({ status: 'published', memo });
    expect(t.store.get()?.status).toBe('published');
  });

  it('간격 제한처럼 결과가 확정된 오류는 같은 키로 재시도하지 않는다', async () => {
    const t = setup();
    t.store.submit(draft, location);
    await t.reject(new ApiRequestError(429, 'RATE_LIMITED', '대기', 30));
    expect(t.store.get()).toMatchObject({ status: 'failed', retryable: false });
    expect((t.store.get() as { message: string }).message).toContain('30초');
    expect(t.store.retry()).toBe(false);
    expect(t.store.draftToEdit()).toEqual(draft);
  });

  it('게시 중에는 새 게시를 시작하거나 안내를 닫을 수 없다', () => {
    const t = setup();
    t.store.submit(draft, location);
    expect(t.store.submit({ body: '두 번째', scrapAllowed: true }, location)).toBe(false);
    t.store.dismiss();
    expect(t.store.get()?.status).toBe('sending');
    expect(t.calls).toHaveLength(1);
  });

  it('새 게시는 새 키를 쓴다', async () => {
    const t = setup();
    t.store.submit(draft, location);
    await t.resolve({ status: 'held' });
    t.store.submit(draft, location);
    expect(t.calls.map((call) => call.key)).toEqual(['key-1', 'key-2']);
  });

  it('작성 시트를 닫으면 결과가 나와도 지도에서 기다리던 중으로 남는다', async () => {
    const t = setup();
    t.store.submit(draft, location);
    t.store.toBackground();
    expect(t.store.get()).toMatchObject({ status: 'sending', background: true });
    await t.resolve({ status: 'held' });
    expect(t.store.get()).toMatchObject({ status: 'held', background: true });
  });
});
