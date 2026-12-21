import { describe, expect, it } from 'vitest';

import { REGIONS } from './korea-map';

describe('전국 지도', () => {
  it('17개 시·도를 모두 그린다', () => {
    expect(new Set(REGIONS.map((region) => region.id)).size).toBe(17);
  });
});
