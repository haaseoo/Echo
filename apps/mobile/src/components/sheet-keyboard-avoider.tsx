import type { ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * 모달 시트 안에서 키보드가 올라오면 그만큼 아래 여백을 늘려, 아래 버튼이 키보드 바로 위에 오게 합니다.
 *
 * React Native의 KeyboardAvoidingView는 시트가 화면 위쪽에서 내려와 있는 만큼을 계산에 넣지 못해,
 * 시트 안에서는 버튼이 키보드에 가려집니다. 시트의 아래쪽은 화면 아래쪽과 같으므로 키보드 높이를 그대로 쓰고,
 * 바깥 SafeAreaView가 이미 넣은 아래 안전 영역만큼은 뺍니다.
 */
export function SheetKeyboardAvoider({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const keyboard = useAnimatedKeyboard();
  const { bottom } = useSafeAreaInsets();
  const animated = useAnimatedStyle(() => ({
    paddingBottom: Math.max(keyboard.height.value - bottom, 0),
  }));
  return <Animated.View style={[styles.fill, style, animated]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
