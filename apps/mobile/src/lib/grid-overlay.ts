import { cellOf, GRID_SIZE_METERS, unproject, type LatLng } from '@echo/shared';

/**
 * 지도에 그릴 100m 격자. 서버와 같은 UTM-K 격자를 기기에서 계산합니다 (서버 요청 없음).
 * - lines: 주변 격자선 [시작 위도, 시작 경도, 끝 위도, 끝 경도]
 * - cell: 내가 있는 칸의 네 꼭짓점. 메모 본문을 읽을 수 있는 유일한 칸입니다.
 */
export type GridOverlay = {
  gridId: string;
  lines: [number, number, number, number][];
  cell: [number, number][];
};

function point(x: number, y: number): [number, number] {
  const { latitude, longitude } = unproject({ x, y });
  return [round7(latitude), round7(longitude)];
}

function round7(value: number) {
  return Math.round(value * 1e7) / 1e7;
}

/** 현재 위치의 격자를 중심으로 가로·세로 radius 칸까지 격자선을 만듭니다. */
export function gridOverlay(location: LatLng, radius: number): GridOverlay {
  const { gridId, column, row } = cellOf(location);
  const size = GRID_SIZE_METERS;
  const [c0, c1] = [column - radius, column + radius + 1];
  const [r0, r1] = [row - radius, row + radius + 1];
  const lines: GridOverlay['lines'] = [];

  // 2km 남짓한 선분은 UTM-K 직선과 위경도 직선의 차이가 1m 미만이라 양 끝점만 씁니다.
  for (let c = c0; c <= c1; c += 1) {
    lines.push([...point(c * size, r0 * size), ...point(c * size, r1 * size)]);
  }
  for (let r = r0; r <= r1; r += 1) {
    lines.push([...point(c0 * size, r * size), ...point(c1 * size, r * size)]);
  }

  const cell: GridOverlay['cell'] = [
    point(column * size, row * size),
    point((column + 1) * size, row * size),
    point((column + 1) * size, (row + 1) * size),
    point(column * size, (row + 1) * size),
  ];
  return { gridId, lines, cell };
}

/** 남은 공개 시간 안내. 서버가 시 단위로 내려 준 만료 시각을 기준으로 합니다. */
export function remainingLabel(expiresAt: string, now: Date): string {
  const hours = Math.floor((new Date(expiresAt).getTime() - now.getTime()) / (60 * 60 * 1000));
  if (hours >= 1) return `${hours}시간 남음`;
  return '곧 사라져요';
}
