import { AppTabs } from '@/components/app-tabs';
import { INITIAL_TAB } from '@/constants/tabs';

// 지도 탭이 가운데에 있어도 앱 시작과 딥링크 복귀 시 지도 탭이 기본으로 열리게 합니다.
export const unstable_settings = { initialRouteName: INITIAL_TAB };

export default function TabsLayout() {
  return <AppTabs />;
}
