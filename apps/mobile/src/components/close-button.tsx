import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Color, Radius, Space } from '@/constants/theme';

/**
 * 앱 전체에서 같은 모양으로 쓰는 닫기(X) 버튼.
 * - sheet: 시트·화면 머리의 44 흰 원 (작성, 메모 상세, 칸 목록, 결과)
 * - card: 흰 카드 안의 32 연회색 원 (지도 안내 카드, 질문 카드)
 * 아이콘 크기·색·굵기는 둘 다 같습니다.
 *
 * 시트·화면의 닫기 버튼은 모두 우측 상단 같은 자리에 둡니다 (손잡이 13 + 12 아래, 오른쪽 20).
 */
export const CLOSE_BUTTON_TOP = Space.x2 + 5 + Space.x3;
export const CLOSE_BUTTON_SIZE = 44;

export function CloseButton({
  onPress,
  variant = 'sheet',
  label = '닫기',
  style,
}: {
  onPress: () => void;
  variant?: 'sheet' | 'card';
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={variant === 'card' ? 8 : 0}
      style={({ pressed }) => [styles.base, styles[variant], pressed && styles.pressed, style]}
    >
      <X size={20} color={Color.fg.neutral} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  sheet: {
    width: CLOSE_BUTTON_SIZE,
    height: CLOSE_BUTTON_SIZE,
    backgroundColor: Color.bg.layerDefault,
  },
  card: { width: 32, height: 32, backgroundColor: Color.bg.neutralWeak },
  pressed: { opacity: 0.6 },
});
