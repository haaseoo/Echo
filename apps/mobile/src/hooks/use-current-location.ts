import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Linking } from 'react-native';

import type { Coordinates } from '@/lib/kakao-map-html';

/** 기기 위치와 수평 오차(미터). 오차를 알 수 없으면 null입니다. */
export type DeviceLocation = Coordinates & { accuracy: number | null };

type LocationStatus = 'checking' | 'granted' | 'denied' | 'unavailable';

/**
 * 화면이 보이고 앱이 포그라운드일 때만 기기 위치를 구독합니다.
 * 위치 규칙에 따라 좌표는 이 기기 안에서만 사용하며, 서버 전송과 로그 출력을 하지 않습니다.
 */
export function useCurrentLocation() {
  const [status, setStatus] = useState<LocationStatus>('checking');
  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let subscription: Location.LocationSubscription | null = null;
      let shouldRun = true;
      // Android 권한 대화상자는 앱을 잠시 background로 보내므로, 복귀 시 중복 실행을 막습니다.
      let inFlight = false;

      const stop = () => {
        shouldRun = false;
        subscription?.remove();
        subscription = null;
      };

      const start = async () => {
        if (inFlight || subscription) return;
        inFlight = true;
        try {
          let permission = await Location.getForegroundPermissionsAsync();
          if (
            !permission.granted &&
            permission.canAskAgain &&
            (permission.status === Location.PermissionStatus.UNDETERMINED || attempt > 0)
          ) {
            permission = await Location.requestForegroundPermissionsAsync();
          }
          if (!shouldRun) return;

          setCanAskAgain(permission.canAskAgain);
          if (!permission.granted) {
            setStatus('denied');
            setLocation(null);
            return;
          }
          if (!(await Location.hasServicesEnabledAsync())) {
            setStatus('unavailable');
            return;
          }
          if (!shouldRun) return;

          setStatus('granted');
          const next = await Location.watchPositionAsync(
            { accuracy: Location.Accuracy.High, distanceInterval: 10 },
            ({ coords }) =>
              setLocation({
                latitude: coords.latitude,
                longitude: coords.longitude,
                accuracy: coords.accuracy ?? null,
              }),
            () => setStatus('unavailable'),
          );
          if (shouldRun) subscription = next;
          else next.remove();
        } catch {
          if (shouldRun) setStatus('unavailable');
        } finally {
          inFlight = false;
        }
      };

      void start();
      const appState = AppState.addEventListener('change', (state) => {
        if (state === 'background') {
          stop();
        } else if (state === 'active') {
          // 설정 앱에서 권한을 바꾸고 돌아온 경우도 여기서 반영됩니다.
          shouldRun = true;
          void start();
        }
      });

      return () => {
        appState.remove();
        stop();
      };
    }, [attempt]),
  );

  const retry = useCallback(() => {
    if (status === 'denied' && canAskAgain) setAttempt((value) => value + 1);
    else void Linking.openSettings();
  }, [canAskAgain, status]);

  return { status, location, retry };
}
