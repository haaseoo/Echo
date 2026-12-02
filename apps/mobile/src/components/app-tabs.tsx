import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, type ImageSourcePropType } from 'react-native';

import archiveActive from '@/assets/images/tabs/archive-active.png';
import archiveInactive from '@/assets/images/tabs/archive-inactive.png';
import mapActive from '@/assets/images/tabs/map-active.png';
import mapInactive from '@/assets/images/tabs/map-inactive.png';
import mypageActive from '@/assets/images/tabs/mypage-active.png';
import mypageInactive from '@/assets/images/tabs/mypage-inactive.png';
import { TABS, type TabName } from '@/constants/tabs';
import { Color } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// 탭 아이콘은 Lucide(https://lucide.dev, ISC)의 map-pin, bookmark, user SVG를 PNG로 변환한 것입니다.
// iOS 26 탭바는 선택되지 않은 탭의 iconColor를 무시하므로, 색을 미리 칠한 이미지를
// 선택 여부에 따라 바꿔 씁니다 (active: Color.fg.brandVivid, inactive: Color.fg.neutralSubtle).
const ICONS: Record<TabName, { default: ImageSourcePropType; selected: ImageSourcePropType }> = {
  archive: { default: archiveInactive, selected: archiveActive },
  index: { default: mapInactive, selected: mapActive },
  mypage: { default: mypageInactive, selected: mypageActive },
};

export function AppTabs() {
  const theme = useTheme();

  return (
    <NativeTabs
      // iOS는 시스템 기본 탭바(iOS 26 Liquid Glass)를 그대로 씁니다. 바탕색을 지정하면 유리 효과가 가려지므로 Android에만 줍니다.
      backgroundColor={Platform.OS === 'android' ? theme.background : undefined}
      tintColor={Color.fg.brandVivid}
      // Android Material 탭바가 선택된 아이콘 뒤에 그리는 알약 배경을 끕니다.
      disableIndicator
      iconColor={{ default: Color.fg.neutralSubtle, selected: Color.fg.brandVivid }}
      labelStyle={{
        default: { color: Color.fg.neutralSubtle },
        selected: { color: Color.fg.brandVivid },
      }}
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
