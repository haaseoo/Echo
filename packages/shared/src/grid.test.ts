import { describe, expect, it } from 'vitest';

import {
  cellCenter,
  cellOf,
  cellsAround,
  distanceToCellCenter,
  isWithinServiceArea,
  parseGridId,
  project,
  unproject,
} from './grid';

// PostGIS ST_Transform(EPSG:4326 → EPSG:5179)으로 구한 기준값입니다.
const REFERENCE = [
  { name: '서울시청', latitude: 37.5665, longitude: 126.978, x: 953901.165, y: 1952032.081 },
  { name: '부산시청', latitude: 35.1796, longitude: 129.0756, x: 1143467.38, y: 1688281.982 },
  { name: '제주시청', latitude: 33.4996, longitude: 126.5312, x: 910010.546, y: 1501279.789 },
];

describe('UTM-K 투영', () => {
  it.each(REFERENCE)('$name 좌표가 PostGIS 결과와 1cm 이내로 같다', (point) => {
    const projected = project(point);
    expect(Math.abs(projected.x - point.x)).toBeLessThan(0.01);
    expect(Math.abs(projected.y - point.y)).toBeLessThan(0.01);
  });

  it.each(REFERENCE)('$name 좌표를 되돌리면 원래 위경도와 같다', (point) => {
    const back = unproject(project(point));
    expect(back.latitude).toBeCloseTo(point.latitude, 8);
    expect(back.longitude).toBeCloseTo(point.longitude, 8);
  });
});

describe('100m 격자', () => {
  it('격자 ID는 100m 단위 열·행이다', () => {
    expect(cellOf({ latitude: 37.5665, longitude: 126.978 })).toEqual({
      gridId: '9539_19520',
      column: 9539,
      row: 19520,
    });
  });

  it('격자 중심점은 다시 같은 격자에 속하고 소수 6자리로 고정된다', () => {
    const cell = cellOf({ latitude: 37.5665, longitude: 126.978 });
    const center = cellCenter(cell);
    expect(cellOf(center).gridId).toBe(cell.gridId);
    expect(distanceToCellCenter(center, cell)).toBeLessThan(0.2);
    expect(center.latitude.toString().split('.')[1]!.length).toBeLessThanOrEqual(6);
  });

  it('격자 안의 어느 지점도 중심점에서 100m 이내다 (대각선 절반 약 70.7m)', () => {
    const cell = cellOf({ latitude: 37.5665, longitude: 126.978 });
    const corner = unproject({ x: cell.column * 100 + 0.01, y: cell.row * 100 + 0.01 });
    expect(cellOf(corner).gridId).toBe(cell.gridId);
    expect(distanceToCellCenter(corner, cell)).toBeGreaterThan(70);
    expect(distanceToCellCenter(corner, cell)).toBeLessThan(71);
  });

  it('경계 바로 건너편은 다른 격자다', () => {
    const cell = cellOf({ latitude: 37.5665, longitude: 126.978 });
    const outside = unproject({ x: cell.column * 100 - 0.5, y: cell.row * 100 + 50 });
    expect(cellOf(outside).gridId).not.toBe(cell.gridId);
  });

  it('격자 ID 형식이 아니면 거절한다', () => {
    expect(parseGridId('9539_19520')).toMatchObject({ column: 9539, row: 19520 });
    expect(parseGridId('9539_19520; drop')).toBeNull();
    expect(parseGridId('-1_2')).toBeNull();
    expect(parseGridId('')).toBeNull();
  });

  it('주변 격자 목록은 (2r+1)² 개다', () => {
    const ids = cellsAround({ column: 10, row: 20 }, 1);
    expect(ids).toHaveLength(9);
    expect(ids).toContain('9_19');
    expect(ids).toContain('11_21');
  });

  it('서비스 지역은 대한민국 주변이다', () => {
    expect(isWithinServiceArea({ latitude: 37.5665, longitude: 126.978 })).toBe(true);
    expect(isWithinServiceArea({ latitude: 35.6762, longitude: 139.6503 })).toBe(false);
    expect(isWithinServiceArea({ latitude: Number.NaN, longitude: 127 })).toBe(false);
  });
});
