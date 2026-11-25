import { describe, expect, it } from 'vitest';

import {
  buildMapLibreMapHtml,
  buildMapStyle,
  MAP_COLORS,
  MAPLIBRE_VERSION,
} from './maplibre-map-html';

describe('시안 지도 (MapLibre)', () => {
  it('바탕은 지도 색(밝은 땅, 연두 공원, 흰 길, 노란 큰길)으로 그린다', () => {
    const layers = buildMapStyle().layers;
    const paint = (id: string) => layers.find((layer) => layer.id === id)?.paint;
    expect(paint('ground')).toEqual({ 'background-color': MAP_COLORS.ground });
    expect(paint('park')).toEqual({ 'fill-color': MAP_COLORS.park });
    expect(paint('road')).toMatchObject({
      'line-color': [
        'match',
        ['get', 'class'],
        ['motorway', 'trunk', 'primary'],
        MAP_COLORS.roadMajor,
        MAP_COLORS.road,
      ],
    });
  });

  it('라이브러리는 고정한 버전으로 불러오고, 앱이 쓰는 조작 함수를 제공한다', () => {
    const html = buildMapLibreMapHtml();
    expect(html).toContain(`maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.js`);
    for (const fn of ['setLocation', 'clearLocation', 'recenter', 'setPins', 'setGrid']) {
      expect(html).toContain(`${fn}: function`);
    }
  });
});
