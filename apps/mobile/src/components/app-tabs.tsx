import { NativeTabs } from 'expo-router/native-tabs';
import type { ImageSourcePropType } from 'react-native';

import mapActive from '@/assets/images/tabs/map-active.png';
import mapInactive from '@/assets/images/tabs/map-inactive.png';
import mypageActive from '@/assets/images/tabs/mypage-active.png';
import mypageInactive from '@/assets/images/tabs/mypage-inactive.png';
import scrapbookActive from '@/assets/images/tabs/scrapbook-active.png';
import scrapbookInactive from '@/assets/images/tabs/scrapbook-inactive.png';
import { TABS, type TabName } from '@/constants/tabs';
import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// 탭 아이콘은 Lucide(https://lucide.dev, ISC)의 map, book-open, user-round SVG를 PNG로 변환한 것입니다.
// iOS 26 탭바는 선택되지 않은 탭의 iconColor를 무시하므로, 색을 미리 칠한 이미지를
// 선택 여부에 따라 바꿔 씁니다 (active: Colors.brand, inactive: Colors.tabInactive).
const ICONS: Record<TabName, { default: ImageSourcePropType; selected: ImageSourcePropType }> = {
  scrapbook: { default: scrapbookInactive, selected: scrapbookActive },
  index: { default: mapInactive, selected: mapActive },
  mypage: { default: mypageInactive, selected: mypageActive },
};

export function AppTabs() {
  const theme = useTheme();

  return (
    <NativeTabs
      backgroundColor={theme.background}
      tintColor={Colors.brand}
      // Android Material 탭바가 선택된 아이콘 뒤에 그리는 알약 배경을 끕니다.
      disableIndicator
      iconColor={{ default: Colors.tabInactive, selected: Colors.brand }}
      labelStyle={{ default: { color: Colors.tabInactive }, selected: { color: Colors.brand } }}
    >
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={ICONS[tab.name]} renderingMode="original" />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
