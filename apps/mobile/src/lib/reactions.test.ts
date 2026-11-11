import { describe, expect, it } from 'vitest';

import { toggleReaction } from './reactions';

const empty = { counts: { hug_heart: 0, paw: 0, rose: 0 }, mine: [] };

describe('toggleReaction', () => {
  it('누르지 않은 반응을 누르면 남긴다', () => {
    expect(toggleReaction(empty, 'rose')).toEqual({
      active: true,
      optimistic: { counts: { hug_heart: 0, paw: 0, rose: 1 }, mine: ['rose'] },
    });
  });

  it('이미 누른 반응을 다시 누르면 그 반응만 취소한다', () => {
    const summary = {
      counts: { hug_heart: 2, paw: 1, rose: 0 },
      mine: ['hug_heart' as const, 'paw' as const],
    };
    expect(toggleReaction(summary, 'hug_heart')).toEqual({
      active: false,
      optimistic: { counts: { hug_heart: 1, paw: 1, rose: 0 }, mine: ['paw'] },
    });
  });

  it('다른 반응을 누르면 기존 반응을 유지한 채 더한다', () => {
    const summary = { counts: { hug_heart: 1, paw: 3, rose: 0 }, mine: ['hug_heart' as const] };
    expect(toggleReaction(summary, 'paw')).toEqual({
      active: true,
      optimistic: { counts: { hug_heart: 1, paw: 4, rose: 0 }, mine: ['hug_heart', 'paw'] },
    });
  });
});
