import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { AppTabs } from '@/components/app-tabs';
import { INITIAL_TAB } from '@/constants/tabs';
import { useSession, useSessionReady } from '@/hooks/use-session';

// 지도 탭이 가운데에 있어도 앱 시작과 딥링크 복귀 시 지도 탭이 기본으로 열리게 합니다.
export const unstable_settings = { anchor: INITIAL_TAB };

/** 시작하기(로그인)를 이미 띄웠는지. 로그인하면 다시 false가 되어, 다음 로그아웃 때 또 띄웁니다. */
let startShown = false;

/**
 * 로그인되어 있지 않으면 시작하기(로그인)를 띄웁니다. 앱을 켤 때와 로그아웃·탈퇴했을 때 모두 해당합니다.
 * "나중에 할게요"로 닫으면 지도는 볼 수 있지만, 메모 작성 화면은 로그인 전에는 게시를 막고 로그인을 안내합니다.
 */
export default function TabsLayout() {
  const router = useRouter();
  const sessionReady = useSessionReady();
  const loggedIn = useSession() !== null;

  useEffect(() => {
    // 기기에 저장된 세션을 불러오기 전에는 로그인 여부를 알 수 없으므로 기다립니다.
    if (!sessionReady) return;
    if (loggedIn) {
      startShown = false;
      return;
    }
    if (startShown) return;
    startShown = true;
    // 탭 화면이 그려진 뒤에, 열려 있던 화면(설정·메모 등)을 모두 닫고 지도 탭 위에 시작하기를 띄웁니다.
    const timer = setTimeout(() => {
      if (router.canDismiss()) router.dismissAll();
      // 지도 탭(INITIAL_TAB)의 주소는 '/'입니다.
      router.navigate('/');
      router.push('/onboarding');
    }, 0);
    return () => clearTimeout(timer);
  }, [router, sessionReady, loggedIn]);

  return <AppTabs />;
}
