import { describe, expect, it } from 'vitest';

import { dayLabel, shortDate } from './dates';

// 2026-11-14 12:00 (한국 시간)
const NOW = new Date('2026-11-14T03:00:00Z');

describe('게시물 날짜 표시', () => {
  it('오늘·어제는 말로, 나머지는 날짜로 보여 준다', () => {
    expect(dayLabel('2026-11-14', NOW)).toBe('오늘');
    expect(dayLabel('2026-11-13', NOW)).toBe('어제');
    expect(dayLabel('2026-11-12', NOW)).toBe('11월 12일');
  });

  it('한국 시간 자정을 기준으로 나눈다', () => {
    // 2026-11-14 00:30 (한국 시간)
    const justAfterMidnight = new Date('2026-11-13T15:30:00Z');
    expect(dayLabel('2026-11-14', justAfterMidnight)).toBe('오늘');
    expect(dayLabel('2026-11-13', justAfterMidnight)).toBe('어제');
  });

  it('날짜 형식이 아니면 빈 글자', () => {
    expect(shortDate('2026-11-08')).toBe('11월 8일');
    expect(shortDate('bad')).toBe('');
  });
});
