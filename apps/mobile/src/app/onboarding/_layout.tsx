import { Stack } from 'expo-router';

import { Color } from '@/constants/theme';

/**
 * 시작하기 묶음: 로그인 → 서비스 소개 → 위치 권한 안내. 알림 권한은 첫 메모 게시 후 시트로 묻습니다.
 * 한 번에 전체 화면으로 띄우고, 화면 사이는 부드럽게 겹쳐 바꿉니다(페이드). 뒤로 밀어 돌아가지 않게 합니다.
 */
export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        animationDuration: 350,
        gestureEnabled: false,
        contentStyle: { backgroundColor: Color.bg.layerBasement },
      }}
    />
  );
}
