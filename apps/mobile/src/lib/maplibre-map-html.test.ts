import { describe, expect, it } from 'vitest';

import {
  buildMapLibreMapHtml,
  buildMapStyle,
  LANDMARK_ICONS,
  MAP_COLORS,
  MAPLIBRE_VERSION,
} from './maplibre-map-html';

describe('시안 지도 (MapLibre)', () => {
  it('바탕은 지도 색(무채색 땅, 연두 공원, 테두리 있는 흰 길, 살구색 고속도로)으로 그린다', () => {
    const layers = buildMapStyle().layers;
    const paint = (id: string) => layers.find((layer) => layer.id === id)?.paint;
    expect(paint('ground')).toEqual({ 'background-color': MAP_COLORS.ground });
    expect(paint('park')).toEqual({ 'fill-color': MAP_COLORS.park });
    // 건물은 크게 확대했을 때만 그린다
    const building = layers.find((layer) => layer.id === 'building');
    expect(building?.minzoom).toBeGreaterThanOrEqual(15);
    // 장소 이름: 먹고 마시는 곳만 주황
    expect(JSON.stringify(layers.find((layer) => layer.id === 'poi-label')?.paint)).toContain(
      MAP_COLORS.food,
    );
    const landuse = JSON.stringify(paint('landuse'));
    expect(landuse).toContain(`"school","${MAP_COLORS.school}"`);
    expect(landuse).not.toContain('"commercial"');
    expect(landuse).not.toContain('"residential"');
    expect(paint('road')).toMatchObject({
      'line-color': ['match', ['get', 'class'], 'motorway', MAP_COLORS.roadMajor, MAP_COLORS.road],
    });
    // 테두리는 길 아래에 깐다
    const ids = layers.map((layer) => layer.id);
    expect(ids.indexOf('road-casing')).toBeLessThan(ids.indexOf('road'));
  });

  it('지하철은 호선별 색으로 그리고, 넓게 볼 때는 숨긴다', () => {
    const style = buildMapStyle();
    const layer = (id: string) => style.layers.find((item) => item.id === id);
    expect(layer('subway')?.paint).toMatchObject({ 'line-color': ['get', 'colour'] });
    expect(layer('subway')?.minzoom).toBe(13);
    expect(layer('subway-station')?.minzoom).toBe(13);
    expect(layer('subway-station-label')?.minzoom).toBeGreaterThanOrEqual(13);
    const lines = style.sources['subway-lines'].data.features;
    const seven = lines.find((line) => line.properties.colour === '#6E7E31');
    expect(seven).toBeDefined();
    const stations = style.sources['subway-stations'].data.features;
    expect(stations.some((station) => station.properties.name === '철산')).toBe(true);
  });

  it('랜드마크와 국보는 그림 아이콘과 이름으로 보여 주고, 국보는 더 확대해야 보인다', () => {
    const style = buildMapStyle();
    const layer = (id: string) => style.layers.find((item) => item.id === id);
    const major = layer('landmark-major');
    const minor = layer('landmark-minor');
    expect(major?.layout).toMatchObject({ 'icon-image': ['concat', 'landmark-', ['get', 'kind']] });
    expect(minor?.minzoom).toBeGreaterThan(major?.minzoom ?? 0);
    // 랜드마크는 다른 이름보다 먼저 보이도록 맨 위에 둔다
    expect(style.layers.at(-1)?.id).toBe('landmark-minor');
    const landmarks = style.sources.landmarks.data.features;
    const deoksugung = landmarks.find((item) => item.properties.name === '덕수궁');
    expect(deoksugung?.properties).toMatchObject({ kind: 'heritage', rank: 1 });
    // 모든 종류에 아이콘이 있다
    for (const item of landmarks) {
      expect(LANDMARK_ICONS[item.properties.kind]).toContain('<svg');
    }
    expect(buildMapLibreMapHtml()).toContain("map.on('styleimagemissing'");
  });

  it('라이브러리는 고정한 버전으로 불러오고, 앱이 쓰는 조작 함수를 제공한다', () => {
    const html = buildMapLibreMapHtml();
    expect(html).toContain(`maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.js`);
    for (const fn of ['setLocation', 'clearLocation', 'recenter', 'setPins', 'setGrid']) {
      expect(html).toContain(`${fn}: function`);
    }
  });
});
