import { describe, expect, it } from 'vitest';

import { toggleReaction } from './reactions';

const empty = { counts: { hug_heart: 0, paw: 0, rose: 0 }, mine: null };

describe('toggleReaction', () => {
  it('반응이 없으면 누른 반응을 남긴다', () => {
    expect(toggleReaction(empty, 'rose')).toEqual({
      next: 'rose',
      optimistic: { counts: { hug_heart: 0, paw: 0, rose: 1 }, mine: 'rose' },
    });
  });

  it('같은 반응을 다시 누르면 취소한다', () => {
    const summary = { counts: { hug_heart: 2, paw: 0, rose: 0 }, mine: 'hug_heart' as const };
    expect(toggleReaction(summary, 'hug_heart')).toEqual({
      next: null,
      optimistic: { counts: { hug_heart: 1, paw: 0, rose: 0 }, mine: null },
    });
  });

  it('다른 반응을 누르면 교체한다', () => {
    const summary = { counts: { hug_heart: 1, paw: 3, rose: 0 }, mine: 'hug_heart' as const };
    expect(toggleReaction(summary, 'paw')).toEqual({
      next: 'paw',
      optimistic: { counts: { hug_heart: 0, paw: 4, rose: 0 }, mine: 'paw' },
    });
  });
});
