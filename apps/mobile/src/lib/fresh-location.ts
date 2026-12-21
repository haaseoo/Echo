import { PROVISIONAL } from '@echo/shared';
import * as Location from 'expo-location';

/** 이만큼 지난 위치까지는 새로 잡지 않고 씁니다. 그동안 걸어서 움직일 수 있는 거리는 칸(100m)보다 훨씬 짧습니다. */
const RECENT_MAX_AGE_MS = 15_000;

/**
 * 요청에 쓸 기기 위치를 빠르게 얻습니다.
 *
 * 지도 화면이 위치를 계속 받고 있으므로, 15초 안에 받은 위치가 충분히 정확하면 그것을 바로 씁니다.
 * 없을 때만 새로 잡습니다(iOS는 실내에서 새로 잡는 데 몇 초 이상 걸릴 수 있음).
 * 좌표는 이 기기 안에서 요청 본문을 만드는 데만 쓰고 저장·로그 출력하지 않습니다.
 */
export async function getFreshLocation(): Promise<Location.LocationObjectCoords> {
  const recent = await Location.getLastKnownPositionAsync({
    maxAge: RECENT_MAX_AGE_MS,
    requiredAccuracy: PROVISIONAL.GPS_ACCURACY_MAX_METERS,
  }).catch(() => null);
  if (recent) return recent.coords;
  const { coords } = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });
  return coords;
}
