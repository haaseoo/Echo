import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Color } from '@/constants/theme';

/** iOS 26 이상에서만 Liquid Glass를 씁니다. 앱이 켜진 동안 바뀌지 않으므로 한 번만 확인합니다. */
const GLASS = isLiquidGlassAvailable();

type Props = {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** 누를 수 있는 요소면 true. 누를 때 유리가 반응합니다. */
  interactive?: boolean;
  /** iOS 26 미만에서 쓰는 바탕색 */
  fallbackColor?: string;
};

/**
 * 지도 위에 뜨는 상단 요소(echo. 로고, 알림 버튼)의 바탕입니다 (피그마 「iOS Liquid Glass」 페이지).
 * iOS 26 이상은 시스템 Liquid Glass, 그 밖에는 흰 바탕 + 그림자로 그립니다.
 * 앱은 다크 모드를 쓰지 않으므로 유리도 항상 밝은 모양으로 고정합니다.
 */
export function GlassSurface({ style, children, interactive = false, fallbackColor }: Props) {
  if (GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme="light"
        isInteractive={interactive}
        style={style}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View
      style={[styles.fallback, fallbackColor ? { backgroundColor: fallbackColor } : null, style]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: Color.bg.layerDefault,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
});
