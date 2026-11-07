import { NativeTabs } from 'expo-router/native-tabs';
import type { ImageSourcePropType } from 'react-native';

import mapIcon from '@/assets/images/tabs/map.png';
import mypageIcon from '@/assets/images/tabs/mypage.png';
import scrapbookIcon from '@/assets/images/tabs/scrapbook.png';
import { TABS, type TabName } from '@/constants/tabs';
import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// 탭 아이콘은 Lucide(https://lucide.dev, ISC)의 map, book-open, user-round SVG를 PNG로 변환한 것입니다.
// 템플릿 모드로 렌더링해 선택 여부에 따라 탭 색이 적용됩니다.
const ICONS: Record<TabName, ImageSourcePropType> = {
  scrapbook: scrapbookIcon,
  index: mapIcon,
  mypage: mypageIcon,
};

export function AppTabs() {
  const theme = useTheme();

  return (
    <NativeTabs
      backgroundColor={theme.background}
      tintColor={Colors.brand}
      labelStyle={{ selected: { color: Colors.brand } }}
    >
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={ICONS[tab.name]} renderingMode="template" />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
