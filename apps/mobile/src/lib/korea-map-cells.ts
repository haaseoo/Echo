import { ISLANDS, REGIONS, type Region, type RegionId } from '@/lib/korea-map';

/**
 * 아카이브 전국 지도를 점으로 그리기 위한 데이터입니다 (피그마 「전국 지도 모양 1 - 점 지도」).
 * 시·도 면(korea-map.ts의 path)을 일정한 간격의 칸으로 나누고, 칸 가운데가 들어가는 시·도에 칸을 붙입니다.
 * 좌표는 korea-map.ts와 같은 402×874 좌표계입니다.
 */

/** 점(칸) 사이 간격 */
export const CELL_PITCH = 6;
/** 점 반지름. 모든 점이 같은 크기이고, 간격(6)보다 작아 이웃 점과 붙지 않습니다. */
export const DOT_RADIUS = 2.2;

export type Cell = { x: number; y: number };

type Point = readonly [number, number];

/** M·L·Z만 쓰는 절대 좌표 path를 고리(닫힌 다각형) 목록으로 바꿉니다. */
export function parsePolygons(path: string): Point[][] {
  const rings: Point[][] = [];
  const pattern = /([MLZ])\s*(?:(-?[\d.]+)[\s,]+(-?[\d.]+))?/g;
  let current: Point[] | null = null;
  for (const match of path.matchAll(pattern)) {
    const [, command, x, y] = match;
    if (command === 'M') {
      current = [[Number(x), Number(y)]];
      rings.push(current);
    } else if (command === 'L' && current) {
      current.push([Number(x), Number(y)]);
    } else if (command === 'Z') {
      current = null;
    }
  }
  return rings;
}

/** 짝홀 규칙으로 점이 고리들 안에 있는지 봅니다. */
function contains(rings: Point[][], x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

function bounds(rings: Point[][]) {
  const xs = rings.flat().map((point) => point[0]);
  const ys = rings.flat().map((point) => point[1]);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

const snap = (value: number) => Math.round(value / CELL_PITCH) * CELL_PITCH;

/**
 * 시·도마다 칸 목록을 만듭니다. 칸 하나는 한 시·도에만 붙습니다 (나중에 그리는 시·도가 우선).
 * 세종처럼 작아서 칸 가운데가 하나도 안 들어가는 시·도는 라벨 위치에 가장 가까운 빈 칸 하나를 줍니다.
 */
export function buildRegionCells(regions: readonly Region[] = REGIONS): Record<RegionId, Cell[]> {
  const owner = new Map<string, RegionId>();
  const shapes = regions.map((region) => ({ region, rings: parsePolygons(region.path) }));

  // 나중에 그리는 시·도(서울·부산 등 작은 지역)가 위에 있으므로 거꾸로 돌며 먼저 차지하게 합니다.
  for (const { region, rings } of [...shapes].reverse()) {
    const box = bounds(rings);
    for (let x = snap(box.minX); x <= box.maxX; x += CELL_PITCH) {
      for (let y = snap(box.minY); y <= box.maxY; y += CELL_PITCH) {
        const key = `${x},${y}`;
        if (!owner.has(key) && contains(rings, x, y)) owner.set(key, region.id);
      }
    }
  }

  fillGaps(owner);

  const cells = Object.fromEntries(regions.map((region) => [region.id, [] as Cell[]])) as Record<
    RegionId,
    Cell[]
  >;
  for (const [key, id] of owner) {
    const [x, y] = key.split(',').map(Number);
    cells[id].push({ x, y });
  }

  for (const { region, rings } of shapes) {
    if (cells[region.id].length > 0) continue;
    const box = bounds(rings);
    const x = snap((box.minX + box.maxX) / 2);
    const y = snap((box.minY + box.maxY) / 2);
    // 다른 시·도의 칸을 빼앗아 옵니다. 작은 지역도 눌러서 고를 수 있어야 하기 때문입니다.
    const key = `${x},${y}`;
    const previous = owner.get(key);
    if (previous) cells[previous] = cells[previous].filter((cell) => cell.x !== x || cell.y !== y);
    owner.set(key, region.id);
    cells[region.id].push({ x, y });
  }

  return cells;
}

const NEIGHBORS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * 단순화한 시·도 경계 사이의 작은 틈 때문에 땅 안에 빈 칸이 생깁니다.
 * 위아래양옆 중 세 곳 이상이 칸인 빈자리는 가장 많이 둘러싼 시·도의 칸으로 채웁니다.
 */
function fillGaps(owner: Map<string, RegionId>) {
  const gaps = new Map<string, RegionId>();
  for (const key of owner.keys()) {
    const [x, y] = key.split(',').map(Number);
    for (const [dx, dy] of NEIGHBORS) {
      const gx = x + dx * CELL_PITCH;
      const gy = y + dy * CELL_PITCH;
      const gapKey = `${gx},${gy}`;
      if (owner.has(gapKey) || gaps.has(gapKey)) continue;
      const around = NEIGHBORS.map(([ax, ay]) =>
        owner.get(`${gx + ax * CELL_PITCH},${gy + ay * CELL_PITCH}`),
      ).filter((id): id is RegionId => id !== undefined);
      if (around.length < 3) continue;
      const tally = new Map<RegionId, number>();
      for (const id of around) tally.set(id, (tally.get(id) ?? 0) + 1);
      gaps.set(gapKey, [...tally].sort((a, b) => b[1] - a[1])[0][0]);
    }
  }
  for (const [key, id] of gaps) owner.set(key, id);
}

/** 점 목록을 path 하나로 합칩니다. 점을 하나씩 그리는 것보다 가볍습니다. */
export function dotsToPath(cells: readonly Cell[], radius: number): string {
  // 반원 두 개(a)로 원 하나를 그립니다.
  return cells
    .map(
      ({ x, y }) =>
        `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0Z`,
    )
    .join('');
}

/** 울릉도는 점 하나로 그립니다. */
export const ULLEUNG_CELL: Cell = { x: snap(ISLANDS.ulleung.cx), y: snap(ISLANDS.ulleung.cy) };

export const REGION_CELLS = buildRegionCells();

/** 시·도마다 메모가 몰린 중심. 지금은 시·도별 개수만 있어 점들의 가운데를 씁니다. */
export const REGION_HOTSPOTS = Object.fromEntries(
  Object.entries(REGION_CELLS).map(([id, cells]) => [
    id,
    {
      x: cells.reduce((sum, cell) => sum + cell.x, 0) / cells.length,
      y: cells.reduce((sum, cell) => sum + cell.y, 0) / cells.length,
    },
  ]),
) as Record<RegionId, Cell>;

/**
 * 메모가 있는 곳의 점을 고릅니다 (시안 1 「점 지도」).
 * 시·도마다 메모가 몰린 중심에서 가까운 점을 그린으로 칠하고, 메모가 많을수록(가장 많은 시·도 기준) 덩어리가 넓습니다.
 * 부산처럼 작은 시·도는 덩어리가 이웃 시·도 점까지 번질 수 있습니다. 두 덩어리가 겹치면 메모가 많은 쪽이 가져갑니다.
 * 결과에 없는 점은 회색입니다.
 */
export function memoDots(
  counts: Partial<Record<RegionId, number>>,
  cells: Record<RegionId, Cell[]> = REGION_CELLS,
  hotspots: Record<RegionId, Cell> = REGION_HOTSPOTS,
): Partial<Record<RegionId, Cell[]>> {
  const owner = new Map<Cell, { id: RegionId; count: number }>();
  const all = Object.values(cells).flat();
  const max = Math.max(0, ...Object.values(counts).map((count) => count ?? 0));
  const claim = (cell: Cell, id: RegionId, count: number) => {
    const previous = owner.get(cell);
    if (!previous || previous.count < count) owner.set(cell, { id, count });
  };
  for (const id of Object.keys(cells) as RegionId[]) {
    const count = counts[id] ?? 0;
    if (!Number.isFinite(count) || count <= 0 || max <= 0) continue;
    // 덩어리 반지름(점 개수). 가장 많은 곳 기준으로 약 1.6칸(적음)~4.7칸(가장 많음)입니다.
    const dots = 1.3 + 3.4 * (count / max) ** 1.3;
    const reach = CELL_PITCH * dots;
    const center = hotspots[id];
    for (const cell of all) {
      if (Math.hypot(cell.x - center.x, cell.y - center.y) <= reach) claim(cell, id, count);
    }
    // 덩어리보다 작은 시·도(서울·부산 등)는 자기 점도 모두 칠합니다.
    if (cells[id].length <= Math.PI * dots * dots) {
      for (const cell of cells[id]) claim(cell, id, count);
    }
  }
  const result: Partial<Record<RegionId, Cell[]>> = {};
  for (const [cell, { id }] of owner) (result[id] ??= []).push(cell);
  return result;
}
