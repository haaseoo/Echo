import { describe, expect, it } from 'vitest';

import { shortDate } from './archive-regions';
import { REGIONS, tierOf } from './korea-map';

describe('전국 지도', () => {
  it('17개 시·도를 모두 그린다', () => {
    expect(new Set(REGIONS.map((region) => region.id)).size).toBe(17);
  });

  it('가장 많은 지역을 기준으로 그린 3단계로 나누고, 메모가 없으면 칠하지 않는다', () => {
    // 피그마 시안 8: 경기 12(진함), 서울 8(중간), 강원 2(연함)
    expect(tierOf(12, 12)).toBe(2);
    expect(tierOf(8, 12)).toBe(1);
    expect(tierOf(2, 12)).toBe(0);
    expect(tierOf(0, 12)).toBeNull();
    expect(tierOf(3, 0)).toBeNull();
  });

  it('날짜를 짧게 쓴다', () => {
    expect(shortDate('2026-11-08')).toBe('11월 8일');
    expect(shortDate('bad')).toBe('');
  });
});
