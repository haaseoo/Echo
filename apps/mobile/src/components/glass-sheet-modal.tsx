import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface } from '@/components/glass-surface';
import { Color, Radius, Space } from '@/constants/theme';

/** iOS 26 시트처럼 화면 가장자리에서 띄운 간격 */
const EDGE = Space.x2;

/**
 * 아래에서 올라오는 짧은 팝업 시트(메모 더보기, 링크 확인).
 * 칸 메모·물음표 핀 시트와 같은 Liquid Glass 바탕을 쓰고, iOS 26 시트처럼 가장자리에서 띄워 둥글게 그립니다.
 * iOS 26 미만은 GlassSurface의 대체 바탕(fallbackColor)으로 그립니다.
 */
export function GlassSheetModal({
  visible,
  onClose,
  children,
  fallbackColor = Color.bg.layerDefault,
  style,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  fallbackColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel="닫기" />
      <GlassSurface
        fallbackColor={fallbackColor}
        style={[
          styles.sheet,
          { paddingBottom: Math.max(insets.bottom - EDGE, 0) + Space.x3 },
          style,
        ]}
      >
        <View style={styles.handle} />
        {children}
      </GlassSurface>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.25)' },
  sheet: {
    position: 'absolute',
    left: EDGE,
    right: EDGE,
    bottom: EDGE,
    borderRadius: 38,
    overflow: 'hidden',
    paddingHorizontal: Space.x5,
    paddingTop: Space.x2_5,
    gap: Space.x3,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: Radius.full,
    backgroundColor: Color.stroke.neutralStrong,
  },
});
