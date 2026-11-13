import { cellOf, distanceToCellCenter, parseGridId } from '@echo/shared';
import { describe, expect, it } from 'vitest';

import { cellRangeOf, gridLines, gridOverlay, remainingLabel } from './grid-overlay';
import { parseMapMessage, setGridScript } from './map-bridge';

const here = { latitude: 37.5665, longitude: 126.978 };

describe('지도 격자', () => {
  it('서버와 같은 격자를 쓰고, 내 칸의 네 꼭짓점은 100m 칸을 이룬다', () => {
    const overlay = gridOverlay(here, 2);
    const cell = cellOf(here);
    expect(overlay.gridId).toBe(cell.gridId);
    expect(overlay.cell).toHaveLength(4);
    // 꼭짓점은 칸 중심에서 대각선 절반(약 70.7m) 거리에 있습니다.
    for (const [latitude, longitude] of overlay.cell) {
      expect(distanceToCellCenter({ latitude, longitude }, cell)).toBeCloseTo(70.71, 0);
    }
  });

  it('반경 r이면 가로·세로 각각 2r+2개의 선을 그린다', () => {
    expect(gridOverlay(here, 2).lines).toHaveLength(12);
    expect(gridOverlay(here, 10).lines).toHaveLength(44);
  });

  it('화면에 보이는 범위를 한 칸 여유 있게 덮고, 너무 넓으면 그리지 않는다', () => {
    // 서울시청 주변 약 1km × 1km
    const range = cellRangeOf({ south: 37.562, west: 126.9725, north: 37.571, east: 126.9835 });
    expect(range).not.toBeNull();
    const here = cellOf({ latitude: 37.5665, longitude: 126.978 });
    expect(range!.c0).toBeLessThan(here.column);
    expect(range!.c1).toBeGreaterThan(here.column);
    const columns = range!.c1 - range!.c0 + 1;
    const rows = range!.r1 - range!.r0 + 1;
    expect(gridLines(range!)).toHaveLength(columns + rows);
    // 약 20km 범위는 격자가 너무 촘촘해 그리지 않습니다.
    expect(cellRangeOf({ south: 37.45, west: 126.85, north: 37.65, east: 127.1 })).toBeNull();
    expect(cellRangeOf({ south: Number.NaN, west: 126.9, north: 37.6, east: 127 })).toBeNull();
  });

  it('격자 스크립트에는 숫자만 넣고, 형식이 맞지 않는 값은 뺀다', () => {
    const script = setGridScript({
      lines: [
        [37.5, 127, 37.6, 127],
        [Number.NaN, 127, 37.6, 127],
        [37.5, 127],
      ],
      cell: [
        [1, 2],
        [3, 4],
        [5, 6],
        [7, 8],
      ],
    });
    expect(script).toBe(
      'window.echoMap.setGrid({"lines":[[37.5,127,37.6,127]],"cell":[[1,2],[3,4],[5,6],[7,8]]}); true;',
    );
    expect(setGridScript(null)).toBe('window.echoMap.setGrid(null); true;');
  });
});

describe('지도 메시지', () => {
  it('핀 누름은 정수 열·행만 받는다', () => {
    expect(parseMapMessage('{"type":"pin","column":9539,"row":19520}')).toEqual({
      type: 'pin',
      column: 9539,
      row: 19520,
    });
    expect(parseGridId('9539_19520')).not.toBeNull();
    expect(parseMapMessage('{"type":"pin","column":"9539","row":1}')).toBeNull();
    expect(parseMapMessage('{"type":"pin","column":1.5,"row":1}')).toBeNull();
    expect(parseMapMessage('{"type":"pin"}')).toBeNull();
    expect(parseMapMessage('{"type":"navigate","url":"https://x"}')).toBeNull();
    expect(parseMapMessage('not json')).toBeNull();
  });

  it('보이는 범위는 위경도 숫자 네 개만 받는다', () => {
    expect(
      parseMapMessage('{"type":"viewport","south":37.5,"west":126.9,"north":37.6,"east":127}'),
    ).toEqual({ type: 'viewport', south: 37.5, west: 126.9, north: 37.6, east: 127 });
    expect(
      parseMapMessage('{"type":"viewport","south":"37.5","west":126.9,"north":37.6,"east":127}'),
    ).toBeNull();
    expect(
      parseMapMessage('{"type":"viewport","south":137.5,"west":126.9,"north":37.6,"east":127}'),
    ).toBeNull();
  });
});

describe('남은 공개 시간', () => {
  const now = new Date('2026-11-07T03:30:00.000Z');

  it('시간 단위로 내림해 보여 준다', () => {
    expect(remainingLabel('2026-11-08T03:00:00.000Z', now)).toBe('23시간 남음');
    expect(remainingLabel('2026-11-07T05:00:00.000Z', now)).toBe('1시간 남음');
  });

  it('1시간 안에 사라지면 따로 안내한다', () => {
    expect(remainingLabel('2026-11-07T04:00:00.000Z', now)).toBe('곧 사라져요');
  });
});
