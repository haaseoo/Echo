import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { AppTabs } from '@/components/app-tabs';
import { INITIAL_TAB } from '@/constants/tabs';
import { sessionStore } from '@/lib/session';

// 지도 탭이 가운데에 있어도 앱 시작과 딥링크 복귀 시 지도 탭이 기본으로 열리게 합니다.
export const unstable_settings = { initialRouteName: INITIAL_TAB };

/** 앱을 켤 때 한 번만 시작하기(로그인)를 띄웁니다. 세션은 아직 기기에 저장하지 않아 켤 때마다 로그인합니다. */
let startShown = false;

export default function TabsLayout() {
  const router = useRouter();

  useEffect(() => {
    if (startShown || sessionStore.get()) return;
    startShown = true;
    // 탭 화면이 그려진 뒤에 띄웁니다.
    const timer = setTimeout(() => router.push('/onboarding'), 0);
    return () => clearTimeout(timer);
  }, [router]);

  return <AppTabs />;
}
