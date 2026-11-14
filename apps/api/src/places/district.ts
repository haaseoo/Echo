import { readFileSync } from 'node:fs';

import { cellCenter, parseGridId, type ArchiveRegion } from '@echo/shared';

/**
 * 격자가 속한 시·군·구를 찾습니다. 보관함 카드에 장소 대신 구 이름을 보여 주는 임시 방법입니다.
 * 나중에 학교·시장 같은 상징적인 장소 이름이 생기면 그것을 먼저 씁니다.
 *
 * 데이터: 통계청 2013년 시군구 경계(southkorea/southkorea-maps, kostat 2013, 단순화본)를
 * 소수점 넷째 자리로 줄였습니다. 이름은 "수원시장안구" → "장안구"처럼 구만 남기고, 인천 남구는 미추홀구로 고쳤습니다.
 * TODO: 출시 전 최신 행정구역으로 바꿉니다 (군위군 대구 편입, 화성시 구 신설 등 미반영).
 *
 * 격자 가운데 좌표는 계산에만 쓰고 저장하거나 로그에 남기지 않습니다.
 */
type Ring = [number, number][];
type District = { name: string; region: ArchiveRegion; polygons: Ring[][] };

export type Place = { name: string; region: ArchiveRegion };

const DISTRICTS: readonly (District & { box: [number, number, number, number] })[] = (
  JSON.parse(readFileSync(new URL('./districts.json', import.meta.url), 'utf8')) as District[]
).map((district) => {
  const points = district.polygons.flat(2);
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  return {
    ...district,
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
});

/** 짝홀 규칙: 바깥 고리 안이고 구멍 안이 아니면 true */
function inPolygon(rings: Ring[], x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** 해안·섬처럼 단순화한 경계 밖으로 나간 격자는 이 거리(도) 안의 가장 가까운 시·군·구로 봅니다. 약 5km */
const NEAREST_LIMIT = 0.05;

function find(longitude: number, latitude: number): Place | null {
  let nearest: { district: District; distance: number } | null = null;
  for (const district of DISTRICTS) {
    const [minX, minY, maxX, maxY] = district.box;
    const dx = Math.max(minX - longitude, 0, longitude - maxX);
    const dy = Math.max(minY - latitude, 0, latitude - maxY);
    const distance = Math.hypot(dx, dy);
    if (
      distance === 0 &&
      district.polygons.some((rings) => inPolygon(rings, longitude, latitude))
    ) {
      return { name: district.name, region: district.region };
    }
    if (distance <= NEAREST_LIMIT && (!nearest || distance < nearest.distance)) {
      nearest = { district, distance };
    }
  }
  return nearest ? { name: nearest.district.name, region: nearest.district.region } : null;
}

const cache = new Map<string, Place | null>();

/** 격자 ID로 시·군·구를 찾습니다. 서비스 지역 밖이거나 찾지 못하면 null */
export function placeOfGrid(gridId: string): Place | null {
  const cached = cache.get(gridId);
  if (cached !== undefined) return cached;
  const cell = parseGridId(gridId);
  const place = cell ? find(cellCenter(cell).longitude, cellCenter(cell).latitude) : null;
  if (cache.size > 10_000) cache.clear();
  cache.set(gridId, place);
  return place;
}
