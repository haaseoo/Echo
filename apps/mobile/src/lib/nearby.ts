import { NEARBY_REFRESH_DISTANCE_METERS, project, type LatLng } from '@echo/shared';

/** 두 위치 사이의 거리(미터). 국내에서는 UTM-K 평면 거리로 충분합니다. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const pa = project(a);
  const pb = project(b);
  return Math.hypot(pa.x - pb.x, pa.y - pb.y);
}

/**
 * 주변 메모를 다시 불러올지 정합니다.
 * 최초 진입과 직접 새로고침 외에는 마지막 조회 위치에서 25m 이상 움직였을 때만 다시 요청합니다.
 */
export function shouldRefetchNearby(lastFetchedAt: LatLng | null, current: LatLng): boolean {
  if (!lastFetchedAt) return true;
  return distanceMeters(lastFetchedAt, current) >= NEARBY_REFRESH_DISTANCE_METERS;
}
