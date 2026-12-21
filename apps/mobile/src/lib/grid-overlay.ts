import { cellOf, GRID_SIZE_METERS, project, unproject, type LatLng } from '@echo/shared';

/**
 * 지도에 그릴 100m 격자. 서버와 같은 UTM-K 격자를 기기에서 계산합니다 (서버 요청 없음).
 * - lines: 격자선 [시작 위도, 시작 경도, 끝 위도, 끝 경도]
 * - cell: 내가 있는 칸의 네 꼭짓점. 메모 본문을 읽을 수 있는 유일한 칸입니다.
 */
export type GridOverlay = {
  lines: [number, number, number, number][];
  cell: [number, number][];
};

/** 지도 화면에 보이는 범위 (위경도) */
export type MapBounds = { south: number; west: number; north: number; east: number };

/** 격자선을 그릴 칸 번호 범위. c1·r1은 마지막 선의 번호입니다. */
export type CellRange = { c0: number; c1: number; r0: number; r1: number };

/**
 * 한 방향으로 이보다 많은 칸이 보이면 격자가 너무 촘촘해 그리지 않습니다 (약 6km).
 * 지도도 이 정도로 축소하면 격자를 숨깁니다.
 */
export const MAX_GRID_CELLS = 60;

function point(x: number, y: number): [number, number] {
  const { latitude, longitude } = unproject({ x, y });
  return [round7(latitude), round7(longitude)];
}

function round7(value: number) {
  return Math.round(value * 1e7) / 1e7;
}

/**
 * 화면에 보이는 범위를 덮는 칸 번호 범위를 구합니다. 가장자리가 비지 않도록 한 칸씩 여유를 둡니다.
 * 너무 넓으면 null입니다.
 */
export function cellRangeOf(bounds: MapBounds): CellRange | null {
  const values = [bounds.south, bounds.west, bounds.north, bounds.east];
  if (!values.every((value) => Number.isFinite(value))) return null;
  const corners = [
    project({ latitude: bounds.south, longitude: bounds.west }),
    project({ latitude: bounds.south, longitude: bounds.east }),
    project({ latitude: bounds.north, longitude: bounds.west }),
    project({ latitude: bounds.north, longitude: bounds.east }),
  ];
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const size = GRID_SIZE_METERS;
  const range = {
    c0: Math.floor(Math.min(...xs) / size) - 1,
    c1: Math.ceil(Math.max(...xs) / size) + 1,
    r0: Math.floor(Math.min(...ys) / size) - 1,
    r1: Math.ceil(Math.max(...ys) / size) + 1,
  };
  if (range.c1 - range.c0 > MAX_GRID_CELLS || range.r1 - range.r0 > MAX_GRID_CELLS) return null;
  return range;
}

export function sameRange(a: CellRange | null, b: CellRange | null): boolean {
  if (!a || !b) return a === b;
  return a.c0 === b.c0 && a.c1 === b.c1 && a.r0 === b.r0 && a.r1 === b.r1;
}

/** 칸 번호 범위의 격자선을 만듭니다. */
export function gridLines({ c0, c1, r0, r1 }: CellRange): GridOverlay['lines'] {
  const size = GRID_SIZE_METERS;
  const lines: GridOverlay['lines'] = [];
  // 6km 안쪽 선분은 UTM-K 직선과 위경도 직선의 차이가 수 m 이내라 양 끝점만 씁니다.
  for (let c = c0; c <= c1; c += 1) {
    lines.push([...point(c * size, r0 * size), ...point(c * size, r1 * size)]);
  }
  for (let r = r0; r <= r1; r += 1) {
    lines.push([...point(c0 * size, r * size), ...point(c1 * size, r * size)]);
  }
  return lines;
}

/** 칸의 네 꼭짓점 */
export function cellCorners({ column, row }: { column: number; row: number }): GridOverlay['cell'] {
  const size = GRID_SIZE_METERS;
  return [
    point(column * size, row * size),
    point((column + 1) * size, row * size),
    point((column + 1) * size, (row + 1) * size),
    point(column * size, (row + 1) * size),
  ];
}

/** 현재 위치의 격자를 중심으로 가로·세로 radius 칸까지 격자선을 만듭니다. */
export function gridOverlay(location: LatLng, radius: number): GridOverlay & { gridId: string } {
  const { gridId, column, row } = cellOf(location);
  const lines = gridLines({
    c0: column - radius,
    c1: column + radius + 1,
    r0: row - radius,
    r1: row + radius + 1,
  });
  return { gridId, lines, cell: cellCorners({ column, row }) };
}

/** 남은 공개 시간 안내. 서버가 시 단위로 내려 준 만료 시각을 기준으로 합니다. */
export function remainingLabel(expiresAt: string, now: Date): string {
  const hours = Math.floor((new Date(expiresAt).getTime() - now.getTime()) / (60 * 60 * 1000));
  if (hours >= 1) return `${hours}시간 남음`;
  return '곧 사라져요';
}
