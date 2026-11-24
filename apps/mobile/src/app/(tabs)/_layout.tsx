import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { AppTabs } from '@/components/app-tabs';
import { INITIAL_TAB } from '@/constants/tabs';
import { useSessionReady } from '@/hooks/use-session';
import { sessionStore } from '@/lib/session';

// 지도 탭이 가운데에 있어도 앱 시작과 딥링크 복귀 시 지도 탭이 기본으로 열리게 합니다.
export const unstable_settings = { initialRouteName: INITIAL_TAB };

/** 앱을 켤 때 한 번만, 로그인되어 있지 않으면 시작하기(로그인)를 띄웁니다. */
let startShown = false;

export default function TabsLayout() {
  const router = useRouter();
  const sessionReady = useSessionReady();

  useEffect(() => {
    // 기기에 저장된 세션을 불러오기 전에는 로그인 여부를 알 수 없으므로 기다립니다.
    if (!sessionReady || startShown || sessionStore.get()) return;
    startShown = true;
    // 탭 화면이 그려진 뒤에 띄웁니다.
    const timer = setTimeout(() => router.push('/onboarding'), 0);
    return () => clearTimeout(timer);
  }, [router, sessionReady]);

  return <AppTabs />;
}
