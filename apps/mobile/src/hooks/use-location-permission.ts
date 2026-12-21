import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

export type LocationPermissionState = {
  granted: boolean;
  undetermined: boolean;
  /** iOS '정확한 위치'. Android와 확인할 수 없을 때는 null */
  precise: boolean | null;
};

/** 위치 권한 상태. 설정 앱에서 바꾸고 돌아올 수 있으므로 화면에 들어올 때마다 다시 확인합니다. */
export function useLocationPermission() {
  const [state, setState] = useState<LocationPermissionState | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Location.getForegroundPermissionsAsync().then((permission) => {
        if (!active) return;
        const accuracy = permission.ios?.accuracy;
        setState({
          granted: permission.granted,
          undetermined: permission.status === Location.PermissionStatus.UNDETERMINED,
          precise: accuracy ? accuracy === 'full' : null,
        });
      });
      return () => {
        active = false;
      };
    }, []),
  );

  return state;
}
