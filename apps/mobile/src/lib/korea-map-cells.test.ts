import { describe, expect, it } from 'vitest';

import { REGIONS } from './korea-map';
import { buildRegionCells, dotsToPath, memoDots, parsePolygons } from './korea-map-cells';

describe('전국 지도 점 (시안 1)', () => {
  const cells = buildRegionCells();

  it('17개 시·도 모두 칸을 하나 이상 가져서 누를 수 있다', () => {
    for (const region of REGIONS) expect(cells[region.id].length).toBeGreaterThan(0);
  });

  it('한 칸은 한 시·도에만 붙는다', () => {
    const keys = Object.values(cells)
      .flat()
      .map(({ x, y }) => `${x},${y}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('큰 도가 작은 시보다 칸이 많다', () => {
    expect(cells.gyeongbuk.length).toBeGreaterThan(cells.seoul.length);
    expect(cells.gyeonggi.length).toBeGreaterThan(cells.seoul.length);
  });

  it('여러 조각으로 된 시·도 경계를 고리별로 읽는다', () => {
    expect(parsePolygons('M0 0L10 0L10 10Z M20 20L30 20L30 30Z')).toHaveLength(2);
  });

  it('점을 원 path로 바꾼다', () => {
    expect(dotsToPath([{ x: 8, y: 16 }], 2)).toBe('M6 16a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z');
  });

  it('메모가 없으면 칠하는 점이 없다', () => {
    expect(memoDots({})).toEqual({});
  });

  it('메모가 많은 곳일수록 그린 덩어리가 넓다', () => {
    const dots = memoDots({ gyeonggi: 12, gangwon: 2 });
    expect(dots.gyeonggi?.length ?? 0).toBeGreaterThan(dots.gangwon?.length ?? 0);
    expect(dots.jeju).toBeUndefined();
  });

  it('작은 시·도는 자기 점을 모두 칠하고 주변으로 번진다', () => {
    const dots = memoDots({ busan: 6 });
    for (const cell of cells.busan) expect(dots.busan).toContainEqual(cell);
    expect(dots.busan?.length ?? 0).toBeGreaterThan(cells.busan.length);
  });
});
