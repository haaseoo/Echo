import { GRID_SIZE_METERS } from './constants';

/**
 * 100m 격자 계산입니다.
 *
 * 위경도를 한국 표준 투영인 UTM-K(EPSG:5179, GRS80 타원체)의 미터 좌표로 바꾼 뒤
 * GRID_SIZE_METERS 단위로 나눠 격자 ID를 만듭니다. 위경도를 그대로 나누면 위도에 따라
 * 격자의 가로 길이가 달라지므로 투영 좌표를 사용합니다.
 *
 * 격자 ID 형식: `{열}_{행}` (예: `9539_19520`). 열 = floor(x / 100), 행 = floor(y / 100).
 * 서버는 이 계산을 메모리에서만 하고, 원본 좌표는 저장하지 않습니다.
 */

export type LatLng = { latitude: number; longitude: number };
export type ProjectedPoint = { x: number; y: number };

// EPSG:5179 매개변수
const A = 6378137;
const F = 1 / 298.257222101;
const LAT0 = toRadians(38);
const LON0 = toRadians(127.5);
const K0 = 0.9996;
const FALSE_EASTING = 1_000_000;
const FALSE_NORTHING = 2_000_000;

const E2 = 2 * F - F * F;
const E4 = E2 * E2;
const E6 = E4 * E2;
const EP2 = E2 / (1 - E2);

/** 서비스 지역(대한민국 주변). UTM-K 오차가 작은 범위로 제한합니다. */
const SERVICE_AREA = { minLat: 32, maxLat: 39.5, minLon: 124, maxLon: 132 } as const;

const GRID_ID_PATTERN = /^(\d{1,7})_(\d{1,7})$/;

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

function toDegrees(radians: number) {
  return (radians * 180) / Math.PI;
}

function meridianArc(phi: number) {
  return (
    A *
    ((1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256) * phi -
      ((3 * E2) / 8 + (3 * E4) / 32 + (45 * E6) / 1024) * Math.sin(2 * phi) +
      ((15 * E4) / 256 + (45 * E6) / 1024) * Math.sin(4 * phi) -
      ((35 * E6) / 3072) * Math.sin(6 * phi))
  );
}

const M0 = meridianArc(LAT0);

export function isWithinServiceArea({ latitude, longitude }: LatLng): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= SERVICE_AREA.minLat &&
    latitude <= SERVICE_AREA.maxLat &&
    longitude >= SERVICE_AREA.minLon &&
    longitude <= SERVICE_AREA.maxLon
  );
}

/** 위경도를 UTM-K 미터 좌표로 변환합니다 (Snyder, Map Projections 8-9~8-10). */
export function project({ latitude, longitude }: LatLng): ProjectedPoint {
  const phi = toRadians(latitude);
  const sin = Math.sin(phi);
  const cos = Math.cos(phi);
  const tan = Math.tan(phi);
  const n = A / Math.sqrt(1 - E2 * sin * sin);
  const t = tan * tan;
  const c = EP2 * cos * cos;
  const a = (toRadians(longitude) - LON0) * cos;
  const m = meridianArc(phi);

  const x =
    FALSE_EASTING +
    K0 *
      n *
      (a + ((1 - t + c) * a ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * EP2) * a ** 5) / 120);
  const y =
    FALSE_NORTHING +
    K0 *
      (m -
        M0 +
        n *
          tan *
          ((a * a) / 2 +
            ((5 - t + 9 * c + 4 * c * c) * a ** 4) / 24 +
            ((61 - 58 * t + t * t + 600 * c - 330 * EP2) * a ** 6) / 720));
  return { x, y };
}

/** UTM-K 미터 좌표를 위경도로 변환합니다 (Snyder, Map Projections 8-12~8-18). */
export function unproject({ x, y }: ProjectedPoint): LatLng {
  const m = M0 + (y - FALSE_NORTHING) / K0;
  const mu = m / (A * (1 - E2 / 4 - (3 * E4) / 64 - (5 * E6) / 256));
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);

  const sin1 = Math.sin(phi1);
  const cos1 = Math.cos(phi1);
  const tan1 = Math.tan(phi1);
  const c1 = EP2 * cos1 * cos1;
  const t1 = tan1 * tan1;
  const n1 = A / Math.sqrt(1 - E2 * sin1 * sin1);
  const r1 = (A * (1 - E2)) / (1 - E2 * sin1 * sin1) ** 1.5;
  const d = (x - FALSE_EASTING) / (n1 * K0);

  const phi =
    phi1 -
    ((n1 * tan1) / r1) *
      ((d * d) / 2 -
        ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * EP2) * d ** 4) / 24 +
        ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * EP2 - 3 * c1 * c1) * d ** 6) / 720);
  const lambda =
    LON0 +
    (d -
      ((1 + 2 * t1 + c1) * d ** 3) / 6 +
      ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * EP2 + 24 * t1 * t1) * d ** 5) / 120) /
      cos1;

  return { latitude: toDegrees(phi), longitude: toDegrees(lambda) };
}

export type GridCell = { gridId: string; column: number; row: number };

export function gridIdOf(column: number, row: number): string {
  return `${column}_${row}`;
}

export function parseGridId(gridId: string): GridCell | null {
  const match = GRID_ID_PATTERN.exec(gridId);
  if (!match) return null;
  const column = Number(match[1]);
  const row = Number(match[2]);
  return { gridId: gridIdOf(column, row), column, row };
}

/** 위치가 속한 격자를 계산합니다. */
export function cellOf(location: LatLng): GridCell {
  const { x, y } = project(location);
  const column = Math.floor(x / GRID_SIZE_METERS);
  const row = Math.floor(y / GRID_SIZE_METERS);
  return { gridId: gridIdOf(column, row), column, row };
}

/** 격자 중심점의 투영 좌표 */
export function cellCenterProjected({ column, row }: Pick<GridCell, 'column' | 'row'>) {
  return {
    x: (column + 0.5) * GRID_SIZE_METERS,
    y: (row + 0.5) * GRID_SIZE_METERS,
  };
}

/** 지도에 표시할 격자 중심점의 위경도. 공개 위치는 항상 이 값을 사용합니다. */
export function cellCenter(cell: Pick<GridCell, 'column' | 'row'>): LatLng {
  const { latitude, longitude } = unproject(cellCenterProjected(cell));
  // 중심점은 공개 값이므로 소수 6자리(약 0.1m)로 고정해 응답을 안정적으로 만듭니다.
  return { latitude: round6(latitude), longitude: round6(longitude) };
}

/** 위치와 격자 중심점 사이의 거리(미터). UTM-K 평면 거리이며 국내에서 오차는 0.1% 미만입니다. */
export function distanceToCellCenter(location: LatLng, cell: Pick<GridCell, 'column' | 'row'>) {
  const point = project(location);
  const center = cellCenterProjected(cell);
  return Math.hypot(point.x - center.x, point.y - center.y);
}

/** 중심 격자를 기준으로 가로·세로 radius 칸까지의 격자 ID를 반환합니다. */
export function cellsAround(cell: Pick<GridCell, 'column' | 'row'>, radius: number): string[] {
  const ids: string[] = [];
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      ids.push(gridIdOf(cell.column + dx, cell.row + dy));
    }
  }
  return ids;
}

function round6(value: number) {
  return Math.round(value * 1e6) / 1e6;
}
