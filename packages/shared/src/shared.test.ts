import { describe, expect, it } from 'vitest';
import { healthResponseSchema, moderationVerdictSchema } from './index';

describe('moderationVerdictSchema', () => {
  it('4단계 판정만 허용한다', () => {
    expect(moderationVerdictSchema.options).toEqual([
      'publish',
      'hold',
      'block',
      'emergency_block',
    ]);
    expect(moderationVerdictSchema.safeParse('approved').success).toBe(false);
  });
});

describe('healthResponseSchema', () => {
  it('DB 장애 시 postgis 값이 null인 응답을 허용한다', () => {
    const result = healthResponseSchema.safeParse({
      status: 'degraded',
      db: 'error',
      postgis: null,
    });
    expect(result.success).toBe(true);
  });
});
