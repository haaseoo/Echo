import {
  ACCESS_DISTANCE_METERS,
  cellOf,
  distanceToCellCenter,
  isWithinServiceArea,
  parseGridId,
  PROVISIONAL,
  type GridCell,
  type LocationInput,
} from '@echo/shared';

import { ApiError } from '../http/errors';

/**
 * 요청 시점의 위치를 서버 메모리에서만 검증합니다. 이 모듈은 좌표를 저장하거나 기록하지 않으며,
 * 호출하는 쪽은 격자 ID만 남기고 좌표를 버립니다.
 */
export function locateUser(location: LocationInput): GridCell {
  if (location.accuracy > PROVISIONAL.GPS_ACCURACY_MAX_METERS) {
    throw new ApiError(
      422,
      'LOCATION_ACCURACY_LOW',
      '위치가 정확하지 않습니다. 잠시 후 다시 시도해 주세요.',
    );
  }
  if (!isWithinServiceArea(location)) {
    throw new ApiError(422, 'LOCATION_UNSUPPORTED', '서비스 지역이 아닙니다.');
  }
  return cellOf(location);
}

/**
 * 열람·작성 권한 판정. 다음을 모두 만족해야 합니다.
 * 1. 사용자와 메모가 같은 격자에 있음 (인접 격자는 불가)
 * 2. 사용자 위치와 격자 중심점의 거리가 100m 이하
 * 100m 격자에서는 1을 만족하면 2도 항상 만족하지만(최대 약 70.7m), 격자 크기가 바뀔 때를 대비해 둘 다 검사합니다.
 */
export function assertInCell(location: LocationInput, gridId: string | null): void {
  const target = gridId ? parseGridId(gridId) : null;
  const user = locateUser(location);
  if (
    !target ||
    user.gridId !== target.gridId ||
    distanceToCellCenter(location, target) > ACCESS_DISTANCE_METERS
  ) {
    throw new ApiError(403, 'LOCATION_OUT_OF_RANGE', '메모가 있는 장소에 가까이 가면 열려요.');
  }
}
