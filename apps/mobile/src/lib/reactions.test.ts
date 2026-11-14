import { REACTION_KINDS } from '@echo/shared';
import { describe, expect, it } from 'vitest';

import { REACTION_MOTIONS, toggleReaction } from './reactions';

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

describe('REACTION_MOTIONS', () => {
  it('세 반응 모두 제자리로 끝나고 0.5초 안에 끝난다', () => {
    for (const kind of REACTION_KINDS) {
      const steps = REACTION_MOTIONS[kind];
      expect(steps.at(-1), kind).toMatchObject({ scale: 1, rotate: 0, translateY: 0 });
      expect(
        steps.reduce((sum, item) => sum + item.duration, 0),
        kind,
      ).toBeLessThanOrEqual(500);
    }
  });

  it('반응마다 모션이 다르다', () => {
    const shapes = REACTION_KINDS.map((kind) => JSON.stringify(REACTION_MOTIONS[kind]));
    expect(new Set(shapes).size).toBe(REACTION_KINDS.length);
  });
});
