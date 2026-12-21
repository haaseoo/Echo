import { Color } from '@/constants/theme';
import { DISTRICT_LABELS } from '@/lib/korea-district-labels';
import { LANDMARKS, type LandmarkKind } from '@/lib/korea-landmarks';
import { SUBWAY_LINES, SUBWAY_STATIONS } from '@/lib/korea-subway';

/**
 * 지도 탭의 동네 지도 페이지입니다. 디자인 규칙(회색 땅 + 흰 도로 + 연두 공원 + 옅은 칸 선)대로 그립니다.
 * window.echoMap을 제공하며 앱은 map-bridge.ts의 스크립트(setPinsScript 등)로 조작합니다.
 *
 * - 지도 엔진: MapLibre GL JS (오픈소스, 바탕 지도 색을 직접 정할 수 있음)
 * - 지도 데이터: OpenFreeMap (오픈스트리트맵 기반, 키 없음). 출시 전 자체 호스팅을 검토합니다.
 * - 타일 요청에는 보고 있는 지도 범위만 담깁니다. 이 페이지는 Echo 서버로 요청하지 않습니다.
 */
export const MAPLIBRE_VERSION = '4.7.1';
const TILES_URL = 'https://tiles.openfreemap.org/planet';
const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

/**
 * 지도 색. 2026-11-25 전체 채도를 올렸습니다(참고: 여행 앱 지도 시안 IMG_6067).
 * 2026-12-21 지도가 전체적으로 노랗다는 의견에 바탕을 무채색으로 바꾸고, 주거 구역 칠과
 * 큰길 노랑을 뺐습니다. 길은 흰색 + 옅은 회색 테두리로, 고속도로만 연한 살구색으로 씁니다(참고: 네이버 지도).
 */
export const MAP_COLORS = {
  ground: '#F3F4F5',
  park: '#D5EACF',
  water: '#B8D7F1',
  /**
   * 땅 용도별 구역 색. 네이버 지도 범례(주거 노랑·공업 청회색·녹지 연두)의 색 계열을
   * 바탕(ground)에 가깝게 아주 연하게 옮겼습니다. 학교는 네이버 기본 지도처럼 연한 파랑입니다.
   * 상업지(살구색)는 칠하지 않기로 했습니다(2026-12-05). 주거지(연한 노랑)도 지도를 노랗게 만들어 뺐습니다(2026-12-21).
   */
  industrial: '#E5E9EF',
  school: '#E2EAF6',
  hospital: '#F7E2E6',
  sports: '#DDEFD8',
  /** 지하철역 동그라미 테두리. 노선은 호선별 공식 색(korea-subway.ts)으로 그립니다. */
  station: '#5A5A5A',
  road: '#FFFFFF',
  /** 길 테두리: 흰 길이 밝은 바탕에서 묻히지 않게 둘레에 아주 옅은 회색을 깝니다. */
  roadCasing: '#DEE0E3',
  /** 고속도로만 연한 살구색으로 구분합니다. 큰길(trunk·primary)은 흰색에 굵기로만 구분합니다. */
  roadMajor: '#F6DDB9',
  roadMajorCasing: '#E8C99C',
  label: '#9E9E9E',
  poi: '#6B6B6B',
  /** 랜드마크·국보: 그림 아이콘은 중간 회색, 이름은 일반 장소보다 조금 진한 굵은 글씨로 씁니다. */
  landmark: '#555555',
  landmarkIcon: '#8C9199',
  /**
   * 건물(2026-12-21 다시 넣음): 확대했을 때 어디가 어디인지 알아볼 수 있게, 바탕보다 한 톤 진한 면 + 옅은 윤곽선.
   */
  building: '#E8E9EC',
  buildingLine: '#D8DADE',
  /**
   * 보조 포인트 색(2026-12-21): 음식점·카페 같은 먹고 마시는 곳만 주황으로 씁니다. 그 밖의 장소는 회색입니다.
   * 그린(브랜드)·노랑(물음표 핀)과 겹치지 않고, 흰 바탕에서 글자 대비 4.5:1 이상인 값입니다.
   */
  food: '#C2410C',
  poiIcon: '#8C9199',
} as const;

/** 주황(MAP_COLORS.food)으로 표시하는 장소 종류 (오픈스트리트맵 poi class) */
const FOOD_CLASSES = ['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'bakery', 'ice_cream'];

/**
 * 랜드마크 그림 아이콘(네이버 지도처럼 단순한 회색 실루엣). 48px로 그려 pixelRatio 2(화면에서 24pt)로 넣습니다.
 * 지도가 아이콘을 처음 찾을 때(styleimagemissing) 이미지로 바꿔 추가합니다.
 */
export const LANDMARK_ICONS: Record<LandmarkKind, string> = (() => {
  const svg = (body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="${MAP_COLORS.landmarkIcon}" stroke="${MAP_COLORS.ground}" stroke-width="0.6" stroke-linejoin="round">${body}</svg>`;
  return {
    // 한옥 지붕 건물: 끝이 위로 들린 처마 + 기둥 셋 + 기단
    heritage: svg(
      '<path d="M1.4 7.6c1.6 1.2 3.4 1.5 5.2 1.1C8.8 8.1 10.6 6.3 12 4c1.4 2.3 3.2 4.1 5.4 4.7 1.8.4 3.6.1 5.2-1.1l-1.5 3.6H2.9z"/><rect x="5.2" y="11.3" width="13.6" height="1.9"/><rect x="6.3" y="13.2" width="2.2" height="5.6"/><rect x="10.9" y="13.2" width="2.2" height="5.6"/><rect x="15.5" y="13.2" width="2.2" height="5.6"/><rect x="3.6" y="18.8" width="16.8" height="2.4" rx="0.5"/>',
    ),
    // 석탑: 지붕돌 세 층 + 기단
    stone: svg(
      '<rect x="11" y="1.8" width="2" height="3.2"/><path d="M6.8 5h10.4l-1.2 2.2H8z"/><rect x="9.2" y="7.2" width="5.6" height="2.4"/><path d="M5.8 9.6h12.4l-1.2 2.2H7z"/><rect x="8.6" y="11.8" width="6.8" height="2.6"/><path d="M4.8 14.4h14.4l-1.2 2.2H6z"/><rect x="5.6" y="16.6" width="12.8" height="4.6" rx="0.5"/>',
    ),
    // 타워: 안테나 + 전망대 + 기둥 + 받침
    tower: svg(
      '<rect x="11.2" y="1.5" width="1.6" height="5"/><path d="M8.2 6.5h7.6l-1.2 3.2H9.4z"/><path d="M10.4 9.7h3.2l1.1 9.1H9.3z"/><rect x="6.5" y="18.8" width="11" height="2.4" rx="0.5"/>',
    ),
    // 그 밖의 장소: 박공 지붕 + 기둥 넷
    place: svg(
      '<path d="M12 2.8l9.2 4.8H2.8z"/><rect x="3.8" y="8.4" width="16.4" height="1.6"/><rect x="5.2" y="10.6" width="2" height="7"/><rect x="9" y="10.6" width="2" height="7"/><rect x="13" y="10.6" width="2" height="7"/><rect x="16.8" y="10.6" width="2" height="7"/><rect x="2.8" y="18.2" width="18.4" height="2.8" rx="0.5"/>',
    ),
  };
})();

/**
 * 장소 이름 위의 작은 아이콘. 내 위치(그린 동그라미)와 헷갈리지 않게 둥근 네모로 그립니다 (2026-12-21).
 * 먹고 마시는 곳은 주황 바탕에 흰 포크·나이프, 나머지는 회색 바탕에 흰 점입니다.
 * 36px로 그려 pixelRatio 2(화면에서 18pt)로 넣습니다.
 */
export const POI_ICONS: Record<'food' | 'other', string> = {
  food: `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><rect x="3" y="3" width="30" height="30" rx="9" fill="${MAP_COLORS.food}" stroke="#FFFFFF" stroke-width="3"/><g fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 10v6a2.5 2.5 0 0 0 5 0v-6M15.5 10v16"/><path d="M23 26V10c-2.2 1-3 3.6-3 6.5 0 1.6.8 2.5 3 2.5"/></g></svg>`,
  other: `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><rect x="6" y="6" width="24" height="24" rx="7" fill="${MAP_COLORS.poiIcon}" stroke="#FFFFFF" stroke-width="3"/><circle cx="18" cy="18" r="3.2" fill="#FFFFFF"/></svg>`,
};

/** 멀어서 열 수 없는 메모 핀의 회색 바탕 (피그마 Pin/locked) */
const MEMO_PIN_LOCKED = '#DCDCD8';

/** 장소 이름은 중요도 순위(rank, 작을수록 중요)가 이 값 이하인 곳만 표시합니다. */
const POI_MAX_RANK = 12;

const DEFAULT_CENTER = { latitude: 37.5665, longitude: 126.978 };
/** 100m 칸을 구분해 볼 수 있는 확대 수준입니다. */
const DEFAULT_ZOOM = 16.5;
/** 이보다 축소하면 100m 격자선이 촘촘해지므로 숨깁니다. */
const GRID_MIN_ZOOM = 14.8;
/** 이보다 축소하면 지하철 노선·역을 숨깁니다. 동네보다 넓게 볼 때는 구 이름과 랜드마크만 남깁니다. */
const SUBWAY_MIN_ZOOM = 13;
/** 물음표 핀 크기 단계: 이보다 축소하면 작은 핀, 그보다 더 축소하면 물음표 없는 점으로 줄입니다. */
const QUESTION_SMALL_ZOOM = 15;
const QUESTION_DOT_ZOOM = 13;

const roadWidth = (minor: number, major: number) => [
  'interpolate',
  ['exponential', 1.6],
  ['zoom'],
  12,
  ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], major * 0.25, minor * 0.15],
  18,
  ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], major * 2.2, minor * 2.2],
];
/** 길 테두리 굵기: 길보다 양쪽으로 조금씩 넓게 그립니다. */
const casingWidth = (minor: number, major: number) => [
  'interpolate',
  ['exponential', 1.6],
  ['zoom'],
  12,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk', 'primary'],
    major * 0.25 + 1,
    minor * 0.15 + 0.6,
  ],
  18,
  ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], major * 2.2 + 2, minor * 2.2 + 1.5],
];
const ROAD_FILTER = [
  'all',
  ['!', ['in', ['get', 'class'], ['literal', ['rail', 'transit', 'ferry', 'path']]]],
  ['!=', ['get', 'brunnel'], 'tunnel'],
];

/** 오픈스트리트맵 땅 용도(landuse class)별 구역 색 */
const LANDUSE_COLORS: Record<string, string> = {
  industrial: MAP_COLORS.industrial,
  school: MAP_COLORS.school,
  university: MAP_COLORS.school,
  college: MAP_COLORS.school,
  kindergarten: MAP_COLORS.school,
  library: MAP_COLORS.school,
  hospital: MAP_COLORS.hospital,
  pitch: MAP_COLORS.sports,
  playground: MAP_COLORS.sports,
  track: MAP_COLORS.sports,
  stadium: MAP_COLORS.sports,
};

const NAME = ['coalesce', ['get', 'name:ko'], ['get', 'name']];

/** 오픈스트리트맵 place 종류별 지명 라벨. 큰 지역일수록 진하고 크게 씁니다. */
function placeLabel(
  id: string,
  classes: string[],
  {
    min,
    max,
    size,
    bold = false,
    filter,
  }: { min: number; max?: number; size: number; bold?: boolean; filter?: unknown[] },
) {
  const byClass = ['in', ['get', 'class'], ['literal', classes]];
  return {
    id,
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: min,
    ...(max === undefined ? {} : { maxzoom: max }),
    filter: filter ? ['all', byClass, filter] : byClass,
    layout: {
      'text-field': NAME,
      'text-font': [bold ? 'Noto Sans Bold' : 'Noto Sans Regular'],
      'text-size': size,
      'text-max-width': 8,
    },
    paint: {
      'text-color': bold ? MAP_COLORS.poi : MAP_COLORS.label,
      'text-halo-color': MAP_COLORS.ground,
      'text-halo-width': 1.5,
    },
  };
}

function poiLayer(id: string, minzoom: number, rankFilter: unknown[]) {
  const isFood = ['in', ['get', 'class'], ['literal', FOOD_CLASSES]];
  return {
    id,
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'poi',
    minzoom,
    // 버스 정류장은 이름이 많고 겹쳐서 빼고, 기차·지하철역은 subway-station-label이 씁니다.
    filter: [
      'all',
      rankFilter,
      ['!=', ['get', 'class'], 'bus'],
      ['!=', ['get', 'class'], 'railway'],
      ['!=', ['get', 'class'], 'entrance'],
    ],
    layout: {
      'icon-image': ['case', isFood, 'poi-food', 'poi-other'],
      'text-field': NAME,
      'text-font': ['Noto Sans Regular'],
      'text-size': 12,
      'text-max-width': 7,
      'text-anchor': 'top',
      'text-offset': [0, 0.8],
      'text-padding': 2,
    },
    paint: {
      'text-color': ['case', isFood, MAP_COLORS.food, MAP_COLORS.poi],
      'text-halo-color': MAP_COLORS.ground,
      'text-halo-width': 1.5,
    },
  };
}

function landmarkLayer(id: string, rank: 1 | 2, minzoom: number) {
  return {
    id,
    type: 'symbol',
    source: 'landmarks',
    minzoom,
    filter: ['==', ['get', 'rank'], rank],
    layout: {
      'icon-image': ['concat', 'landmark-', ['get', 'kind']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 15, 1],
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11.5, 15, 12.5],
      'text-anchor': 'top',
      'text-offset': [0, 1],
      'text-max-width': 7,
      'text-padding': 4,
    },
    paint: {
      'text-color': MAP_COLORS.landmark,
      'text-halo-color': MAP_COLORS.ground,
      'text-halo-width': 1.5,
    },
  };
}

export function buildMapStyle() {
  const name = NAME;
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    sources: {
      openmaptiles: { type: 'vector', url: TILES_URL },
      districts: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: DISTRICT_LABELS.map(([name, longitude, latitude]) => ({
            type: 'Feature',
            properties: { name },
            geometry: { type: 'Point', coordinates: [longitude, latitude] },
          })),
        },
      },
      // 지하철: 지도 타일에는 호선 정보가 없어 따로 둔 노선·역 데이터(korea-subway.ts)로 그립니다.
      'subway-lines': {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: SUBWAY_LINES.map(({ colour, paths }) => ({
            type: 'Feature',
            properties: { colour },
            geometry: { type: 'MultiLineString', coordinates: paths },
          })),
        },
      },
      // 랜드마크·국보: 지도 타일에는 궁궐 같은 큰 장소 이름이 없어 따로 둔 위치(korea-landmarks.ts)로 그립니다.
      landmarks: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: LANDMARKS.map(([name, kind, rank, longitude, latitude]) => ({
            type: 'Feature',
            properties: { name, kind, rank },
            geometry: { type: 'Point', coordinates: [longitude, latitude] },
          })),
        },
      },
      'subway-stations': {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: SUBWAY_STATIONS.map(([name, longitude, latitude]) => ({
            type: 'Feature',
            properties: { name },
            geometry: { type: 'Point', coordinates: [longitude, latitude] },
          })),
        },
      },
    },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': MAP_COLORS.ground } },
      {
        id: 'park',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        paint: { 'fill-color': MAP_COLORS.park },
      },
      {
        id: 'green',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood']]],
        paint: { 'fill-color': MAP_COLORS.park },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: { 'fill-color': MAP_COLORS.water },
      },
      {
        // 구역: 주거·상업·학교 등 땅 용도별로 연하게 칠합니다. 목록에 없는 용도는 칠하지 않습니다.
        id: 'landuse',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        minzoom: 12,
        filter: ['in', ['get', 'class'], ['literal', Object.keys(LANDUSE_COLORS)]],
        paint: {
          'fill-color': [
            'match',
            ['get', 'class'],
            ...Object.entries(LANDUSE_COLORS).flat(),
            MAP_COLORS.ground,
          ],
        },
      },
      {
        // 건물: 2026-12-13에 뺐다가, 확대해도 어디인지 알아보기 어려워 다시 넣었습니다(2026-12-21).
        // 동네 단위로 볼 때(15.5 미만)는 그리지 않아 축소 화면이 어지럽지 않게 합니다.
        id: 'building',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 15.5,
        paint: {
          'fill-color': MAP_COLORS.building,
          'fill-outline-color': MAP_COLORS.buildingLine,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 15.5, 0, 16.5, 1],
        },
      },
      {
        // 길 테두리: 길 아래에 조금 더 굵게 깔아 흰 길의 윤곽을 만듭니다.
        id: 'road-casing',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ROAD_FILTER,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'match',
            ['get', 'class'],
            'motorway',
            MAP_COLORS.roadMajorCasing,
            MAP_COLORS.roadCasing,
          ],
          'line-width': casingWidth(6, 10),
        },
      },
      {
        id: 'road',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ROAD_FILTER,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'match',
            ['get', 'class'],
            'motorway',
            MAP_COLORS.roadMajor,
            MAP_COLORS.road,
          ],
          'line-width': roadWidth(6, 10),
        },
      },
      {
        // 지하철 노선: 호선별 색을 반투명하게, 땅속 구간도 실선으로 그립니다. 넓게 볼 때는 숨깁니다.
        id: 'subway',
        type: 'line',
        source: 'subway-lines',
        minzoom: SUBWAY_MIN_ZOOM,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'colour'],
          'line-opacity': 0.45,
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.8, 17, 3],
        },
      },
      {
        // 길 이름: 길을 따라 작게 씁니다.
        id: 'road-label',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'transportation_name',
        minzoom: 15,
        layout: {
          'symbol-placement': 'line',
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
        },
        paint: {
          'text-color': MAP_COLORS.label,
          'text-halo-color': MAP_COLORS.road,
          'text-halo-width': 1.5,
        },
      },
      {
        // 지하철역: 흰 동그라미 + 진한 테두리. 노선과 함께 넓게 볼 때는 숨깁니다.
        id: 'subway-station',
        type: 'circle',
        source: 'subway-stations',
        minzoom: SUBWAY_MIN_ZOOM,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 3, 17, 5.5],
          'circle-color': MAP_COLORS.road,
          'circle-stroke-color': MAP_COLORS.station,
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13, 1.5, 15, 2],
        },
      },
      {
        // 역 이름: 겹치면 MapLibre가 일부를 숨깁니다.
        id: 'subway-station-label',
        type: 'symbol',
        source: 'subway-stations',
        minzoom: SUBWAY_MIN_ZOOM + 0.5,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 13.5, 10.5, 15, 12],
          'text-anchor': 'top',
          'text-offset': [0, 0.6],
          'text-padding': 4,
        },
        paint: {
          'text-color': MAP_COLORS.poi,
          'text-halo-color': MAP_COLORS.ground,
          'text-halo-width': 1.5,
        },
      },
      // 장소 이름: 동그라미 아이콘 + 이름. 먹고 마시는 곳은 주황, 나머지는 회색입니다.
      // 중요한 곳(rank 12 이하)은 15부터, 나머지는 17부터 보여 줍니다.
      poiLayer('poi-label', 15, ['<=', ['get', 'rank'], POI_MAX_RANK]),
      poiLayer('poi-label-detail', 17, ['>', ['get', 'rank'], POI_MAX_RANK]),
      // 지명: 확대 수준에 따라 시·도 → 시·군 → 구 → 동 순서로 보여 줍니다.
      // 축소해도 지금 어느 지역을 보고 있는지 알 수 있게 합니다.
      // 시·도: 일본 현과 북한(state)은 빼고 한국 시·도만 씁니다.
      placeLabel('province-label', ['province'], {
        min: 5,
        max: 9.5,
        size: 15,
        bold: true,
        filter: ['!', ['in', '현', ['coalesce', ['get', 'name:ko'], '']]],
      }),
      // 시: 읍·면(town)은 너무 많아 넣지 않습니다.
      placeLabel('city-label', ['city'], { min: 8, max: 13, size: 14, bold: true }),
      // 구: 지도 타일에 없어 따로 둔 위치(korea-district-labels.ts)로 그립니다.
      {
        id: 'district-label',
        type: 'symbol',
        source: 'districts',
        minzoom: 10.5,
        maxzoom: 15,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 13,
        },
        paint: {
          'text-color': MAP_COLORS.poi,
          'text-halo-color': MAP_COLORS.ground,
          'text-halo-width': 1.5,
        },
      },
      placeLabel('suburb-label', ['suburb'], { min: 12, max: 16, size: 12 }),
      placeLabel('neighbourhood-label', ['quarter', 'neighbourhood'], { min: 14, size: 12 }),
      // 랜드마크는 맨 위에 두어 다른 이름과 겹칠 때 먼저 보이게 합니다. 국보 등(rank 2)은 더 확대해야 보입니다.
      landmarkLayer('landmark-major', 1, 11),
      landmarkLayer('landmark-minor', 2, 14.5),
    ],
  };
}

/**
 * MapLibre 지도 페이지를 만듭니다. 내 위치는 앱에서 주입하며 페이지에서 Echo 서버로 요청을 보내지 않습니다.
 */
export function buildMapLibreMapHtml(): string {
  const base = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist`;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="${base}/maplibre-gl.css" />
<style>
  html, body, #map { margin: 0; width: 100%; height: 100%; background: ${MAP_COLORS.ground}; }
  .my-location {
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    border: 3px solid #fff;
    border-radius: 50%;
    background: ${Color.bg.brandSolid};
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
  }
  /*
   * 메모 핀 (피그마 Pin): 다른 칸(멀어서 못 여는 메모)은 회색 알약 + 회색 글자,
   * 내가 있는 칸(열 수 있는 메모)은 에코 그린 알약 + 흰 테두리 + 흰 글자.
   */
  .memo-pin {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 4px;
    height: 34px;
    padding: 0 12px;
    border-radius: 17px;
    background: ${MEMO_PIN_LOCKED};
    color: ${Color.fg.neutralMuted};
    font: 600 15px/26px -apple-system, sans-serif;
  }
  .memo-pin svg { width: 16px; height: 16px; }
  body.far .memo-pin.locked { display: none; }
  .memo-pin.open {
    background: ${Color.bg.brandSolid};
    color: #fff;
    border: 2px solid #fff;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
  }
  /* 물음표 핀: 운영자 질문. 사용자 메모와 구분되게 노랑 원 + 갈색 물음표 (피그마 Pin/question) */
  .question-pin {
    box-sizing: border-box;
    width: 36px;
    height: 36px;
    border: 2px solid #fff;
    border-radius: 18px;
    background: ${Color.bg.question};
    color: ${Color.fg.question};
    font: 600 18px/32px -apple-system, sans-serif;
    text-align: center;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  }
  /* 축소할수록 물음표 핀을 줄여 겹치지 않게 합니다. 더 줄이면 물음표 없는 노란 점만 남깁니다. */
  body.q-small .question-pin { width: 26px; height: 26px; border-radius: 13px; border-width: 1.5px; font-size: 14px; line-height: 23px; }
  body.q-dot .question-pin { width: 12px; height: 12px; border-radius: 6px; border-width: 1.5px; font-size: 0; }
  /*
   * 새로 나타난 핀은 위에서 살짝 떨어지며 튕깁니다 (spring 느낌의 cubic-bezier, 60ms 간격).
   * 마커 위치는 MapLibre가 transform으로 잡으므로 translate·scale 속성만 움직여 겹치지 않게 합니다.
   */
  @keyframes pin-enter { from { translate: 0 -14px; scale: 0.85; opacity: 0; } }
  .enter { animation: pin-enter 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) backwards; }
  @media (prefers-reduced-motion: reduce) { .enter { animation: none; } }
  .memo-pin.pending { background: #fff; color: ${Color.fg.brandVivid}; border: 1.5px dashed ${Color.stroke.brand}; }
</style>
</head>
<body>
<div id="map"></div>
<script>
  function post(type, extra) {
    var message = { type: type };
    if (extra) { for (var key in extra) message[key] = extra[key]; }
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }
</script>
<script src="${base}/maplibre-gl.js" onerror="post('error')"></script>
<script>
  (function () {
    if (!window.maplibregl) return;

    var map = new maplibregl.Map({
      container: 'map',
      style: ${JSON.stringify(buildMapStyle())},
      center: [${DEFAULT_CENTER.longitude}, ${DEFAULT_CENTER.latitude}],
      zoom: ${DEFAULT_ZOOM},
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
    });
    map.touchZoomRotate.disableRotation();
    // 랜드마크 그림 아이콘: 지도가 처음 찾을 때 SVG를 이미지로 바꿔 넣습니다.
    var LANDMARK_ICONS = ${JSON.stringify(LANDMARK_ICONS)};
    var POI_ICONS = ${JSON.stringify(POI_ICONS)};
    map.on('styleimagemissing', function (event) {
      var isPoi = event.id.indexOf('poi-') === 0;
      var svg = isPoi
        ? POI_ICONS[event.id.replace('poi-', '')]
        : event.id.indexOf('landmark-') === 0 && LANDMARK_ICONS[event.id.replace('landmark-', '')];
      if (!svg) return;
      var size = isPoi ? 36 : 48;
      var image = new Image(size, size);
      image.onload = function () {
        if (!map.hasImage(event.id)) map.addImage(event.id, image, { pixelRatio: 2 });
      };
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });

    var dot = document.createElement('div');
    dot.className = 'my-location';
    dot.style.zIndex = '3';
    var marker = new maplibregl.Marker({ element: dot });
    var current = null;
    /*
     * 메아리 링: LottieFiles 「Circle Fade Loader」(Lottie Simple License)의 움직임을
     * 우리 그린으로 옮겼습니다. 반투명(10%) 원판이 0.67초마다 하나씩 생겨
     * 3초 동안 r0 → r80으로 일정하게 커지고, 마지막 0.67초에 사라집니다.
     * 원판이 겹쳐 가운데는 진하고 바깥은 옅게 퍼집니다.
     * HTML 마커 안에서 CSS로 움직이면 WKWebView가 멈춘 사본과 움직이는 사본을
     * 겹쳐 그리므로, 지도(GL) circle 레이어로 그리고 매 프레임 크기만 바꿉니다.
     */
    var WAVE = { to: 80, life: 3000, fade: 667, interval: 667, count: 5, opacity: 0.1 };
    WAVE.cycle = WAVE.interval * WAVE.count;
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var ringsShown = false;
    var ringsFrame = 0;
    function drawRings(now) {
      ringsFrame = 0;
      if (!ringsShown || reduceMotion) return;
      for (var i = 0; i < WAVE.count; i++) {
        var age = ((now - WAVE.interval * i) % WAVE.cycle + WAVE.cycle) % WAVE.cycle;
        var id = 'echo-wave-' + i;
        if (age >= WAVE.life) {
          map.setPaintProperty(id, 'circle-opacity', 0);
          continue;
        }
        var fadeLeft = Math.min(1, (WAVE.life - age) / WAVE.fade);
        map.setPaintProperty(id, 'circle-radius', WAVE.to * (age / WAVE.life));
        map.setPaintProperty(id, 'circle-opacity', WAVE.opacity * fadeLeft);
      }
      if (map.getZoom() >= ${GRID_MIN_ZOOM}) {
        ringsFrame = requestAnimationFrame(drawRings);
      }
    }
    function startRings() {
      if (!ringsFrame) ringsFrame = requestAnimationFrame(drawRings);
    }
    map.on('zoomend', startRings);
    // 격자가 안 보일 만큼 줄이면 잠긴 메모 핀은 숨기고 내 칸 핀만 남깁니다.
    var QUESTION_OFFSET = { full: [18, 14], small: [13, 10], dot: [6, 5] };
    var questionSize = '';
    function updateFar() {
      var zoom = map.getZoom();
      document.body.classList.toggle('far', zoom < ${GRID_MIN_ZOOM});
      var size = zoom < ${QUESTION_DOT_ZOOM} ? 'dot' : zoom < ${QUESTION_SMALL_ZOOM} ? 'small' : 'full';
      if (size === questionSize) return;
      questionSize = size;
      document.body.classList.toggle('q-small', size === 'small');
      document.body.classList.toggle('q-dot', size === 'dot');
      questionPins.forEach(function (pin) { pin.setOffset(QUESTION_OFFSET[size]); });
    }
    var pins = [];
    var questionPins = [];
    // 이미 보이던 핀은 다시 그려도 움직이지 않고, 처음 나타난 핀만 떨어지는 애니메이션을 줍니다.
    var shownPinKeys = {};
    var shownQuestionKeys = {};
    function markEntering(content, key, shown, next, order) {
      next[key] = true;
      if (shown[key]) return order;
      content.classList.add('enter');
      content.style.animationDelay = Math.min(order, 10) * 60 + 'ms';
      return order + 1;
    }
    map.on('zoom', updateFar);
    updateFar();
    // 내 위치를 따라갑니다. 지도를 드래그하면 멈추고 recenter로 다시 시작합니다.
    var following = true;
    map.on('dragstart', function () { following = false; });

    var EMPTY = { type: 'FeatureCollection', features: [] };
    // lucide message-circle
    var BUBBLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>';
    // lucide lock-keyhole: 내 칸이 아니라 열 수 없는 메모 핀
    var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="16" r="1"/><rect x="3" y="10" width="18" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3"/></svg>';

    map.on('load', function () {
      map.addSource('grid-lines', { type: 'geojson', data: EMPTY });
      map.addSource('grid-cell', { type: 'geojson', data: EMPTY });
      map.addLayer({
        id: 'grid-lines', type: 'line', source: 'grid-lines', minzoom: ${GRID_MIN_ZOOM},
        paint: { 'line-color': '#000000', 'line-opacity': 0.12, 'line-width': 1 },
      });
      map.addLayer({
        id: 'grid-cell-fill', type: 'fill', source: 'grid-cell', minzoom: ${GRID_MIN_ZOOM},
        paint: { 'fill-color': '${Color.bg.brandSolid}', 'fill-opacity': 0.1 },
      });
      map.addLayer({
        id: 'grid-cell-line', type: 'line', source: 'grid-cell', minzoom: ${GRID_MIN_ZOOM},
        paint: { 'line-color': '${Color.stroke.brand}', 'line-opacity': 0.8, 'line-width': 2 },
      });
      map.addSource('echo-rings', { type: 'geojson', data: EMPTY });
      for (var w = 0; w < WAVE.count; w++) {
        // 동작 줄이기가 켜져 있으면 원판 하나만 멈춘 채로 보여 줍니다.
        var still = reduceMotion && w === 0;
        map.addLayer({
          id: 'echo-wave-' + w, type: 'circle', source: 'echo-rings', minzoom: ${GRID_MIN_ZOOM},
          paint: {
            'circle-radius': still ? WAVE.to / 2 : 0,
            'circle-color': '${Color.bg.brandSolid}',
            'circle-opacity': still ? WAVE.opacity * 2 : 0,
            'circle-pitch-alignment': 'map',
          },
        });
      }

      window.echoMap = {
        setLocation: function (latitude, longitude) {
          var isFirst = current === null;
          current = [longitude, latitude];
          marker.setLngLat(current);
          if (isFirst) {
            marker.addTo(map);
            map.jumpTo({ center: current });
          } else if (following) {
            map.easeTo({ center: current });
          }
        },
        clearLocation: function () {
          current = null;
          following = true;
          marker.remove();
        },
        recenter: function () {
          following = true;
          if (current) map.easeTo({ center: current });
        },
        // 같은 격자의 메모는 격자 중심점 한 곳에 개수로 표시합니다. 내가 있는 격자만 강조합니다.
        setPins: function (items) {
          pins.forEach(function (pin) { pin.remove(); });
          var nextKeys = {};
          var entering = 0;
          pins = items.map(function (item) {
            var content = document.createElement('div');
            if (!item[4]) {
              content.addEventListener('click', function () {
                post('pin', { column: item[5], row: item[6] });
              });
            }
            content.className = item[4] ? 'memo-pin pending' : item[3] ? 'memo-pin open' : 'memo-pin locked';
            content.style.zIndex = '2';
            if (item[4]) {
              content.textContent = '게시 중';
            } else {
              content.innerHTML = item[3] ? BUBBLE : LOCK;
              content.appendChild(document.createTextNode(String(item[2])));
            }
            entering = markEntering(content, item[0] + ',' + item[1], shownPinKeys, nextKeys, entering);
            return new maplibregl.Marker({ element: content }).setLngLat([item[1], item[0]]).addTo(map);
          });
          shownPinKeys = nextKeys;
        },
        // 물음표 핀. 같은 칸의 메모 핀과 겹치지 않게 오른쪽 아래로 조금 비켜 놓습니다.
        setQuestions: function (items) {
          questionPins.forEach(function (pin) { pin.remove(); });
          var nextKeys = {};
          var entering = 0;
          questionPins = items.map(function (item) {
            var content = document.createElement('div');
            // 물음표 핀은 멀리 있어도 같은 노랑으로 보입니다 (답하기만 그 칸 안에서).
            content.className = 'question-pin';
            content.style.zIndex = '2';
            content.textContent = '?';
            content.addEventListener('click', function () { post('question', { index: item[3] }); });
            entering = markEntering(content, item[0] + ',' + item[1], shownQuestionKeys, nextKeys, entering);
            return new maplibregl.Marker({ element: content, offset: QUESTION_OFFSET[questionSize] })
              .setLngLat([item[1], item[0]])
              .addTo(map);
          });
          shownQuestionKeys = nextKeys;
        },
        setGrid: function (grid) {
          var lines = EMPTY;
          var cell = EMPTY;
          if (grid) {
            lines = {
              type: 'FeatureCollection',
              features: grid.lines.map(function (line) {
                return {
                  type: 'Feature', properties: {},
                  geometry: { type: 'LineString', coordinates: [[line[1], line[0]], [line[3], line[2]]] },
                };
              }),
            };
            if (grid.cell.length === 4) {
              var ring = grid.cell.map(function (corner) { return [corner[1], corner[0]]; });
              ring.push(ring[0]);
              cell = {
                type: 'FeatureCollection',
                features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }],
              };
            }
          }
          map.getSource('grid-lines').setData(lines);
          map.getSource('grid-cell').setData(cell);
          // 내 칸 중심(네 꼭짓점의 평균)에 메아리 링을 둡니다.
          if (grid && grid.cell.length === 4) {
            var lat = 0, lng = 0;
            grid.cell.forEach(function (corner) { lat += corner[0] / 4; lng += corner[1] / 4; });
            map.getSource('echo-rings').setData({
              type: 'FeatureCollection',
              features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [lng, lat] } }],
            });
            ringsShown = true;
            startRings();
          } else if (ringsShown) {
            map.getSource('echo-rings').setData(EMPTY);
            ringsShown = false;
          }
        },
      };
      post('ready');
      // 화면에 보이는 범위를 앱에 알려 그 범위만큼 격자를 받습니다.
      function postViewport() {
        var bounds = map.getBounds();
        post('viewport', { south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast() });
      }
      map.on('moveend', postViewport);
      postViewport();
    });
  })();
</script>
</body>
</html>`;
}
