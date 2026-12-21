import type { NearbyResponse } from '@echo/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { DeviceLocation } from '@/hooks/use-current-location';
import { api } from '@/lib/api';
import { isAccuracyEnough } from '@/lib/memo-messages';
import { memoEvents } from '@/lib/memo-events';
import type { Session } from '@/lib/session';
import { shouldRefetchNearby } from '@/lib/nearby';

/**
 * 주변 격자별 메모 수와 물음표 핀 질문을 불러옵니다. 로그인했고 위치 정확도가 충분할 때만 요청합니다.
 * 위치는 요청 본문으로만 보내며, 25m 이상 움직였거나 메모를 새로 남겼을 때 다시 불러옵니다.
 * 지도 화면으로 돌아오거나(시트·다른 탭에서) 앱이 다시 앞으로 올 때도 다시 불러옵니다.
 */
export function useNearbyMemos(location: DeviceLocation | null, session: Session | null) {
  const [cells, setCells] = useState<NearbyResponse['cells']>([]);
  const [questions, setQuestions] = useState<NearbyResponse['questions']>([]);
  // 주변 조회가 한 번이라도 끝났는지. "주변에 메모 없음" 안내를 조회 전에 띄우지 않기 위해 씁니다.
  const [loaded, setLoaded] = useState(false);
  const lastFetchedAt = useRef<DeviceLocation | null>(null);
  const latest = useRef(location);
  const signedIn = useRef(session !== null);
  signedIn.current = session !== null;

  const load = useCallback(async (current: DeviceLocation | null, force: boolean) => {
    if (!current || !isAccuracyEnough(current.accuracy)) return;
    if (!force && !shouldRefetchNearby(lastFetchedAt.current, current)) return;
    lastFetchedAt.current = current;
    try {
      const result = await api.nearby({
        latitude: current.latitude,
        longitude: current.longitude,
        accuracy: current.accuracy!,
      });
      setCells(result.cells);
      setQuestions(result.questions);
      setLoaded(true);
    } catch {
      // 핀을 못 불러와도 지도는 그대로 씁니다. 다음 이동 때 다시 시도합니다.
      lastFetchedAt.current = null;
    }
  }, []);

  useEffect(() => {
    latest.current = location;
    if (!session) {
      setCells([]);
      setQuestions([]);
      setLoaded(false);
      lastFetchedAt.current = null;
      return;
    }
    void load(location, false);
  }, [session, location, load]);

  useEffect(() => memoEvents.onPublished(() => void load(latest.current, true)), [load]);

  // 첫 조회는 위 effect가 하므로, 한 번 불러온 뒤의 복귀에서만 다시 불러옵니다.
  const refresh = useCallback(() => {
    if (signedIn.current && lastFetchedAt.current) void load(latest.current, true);
  }, [load]);

  useFocusEffect(refresh);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  return { cells, questions, loaded };
}
