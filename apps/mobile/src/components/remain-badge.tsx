import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';

/** 강조가 유지되는 시간. 끝나면 평소 배지로 돌아갑니다. */
const HIGHLIGHT_MS = 2600;

/**
 * 메모의 남은 공개 시간 배지.
 * 답장으로 공개 시간이 늘어나면 `highlightKey`를 바꿔 강조합니다 (피그마 「메모 상세 - 답장 보낸 직후 (v2)」):
 * 배지가 그린으로 채워지고, 바깥 고리가 한 번 퍼졌다가 잦아든 뒤 평소 모양으로 돌아옵니다.
 */
export function RemainBadge({ label, highlightKey }: { label: string; highlightKey: number }) {
  const ring = useSharedValue(0);
  const fill = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (highlightKey === 0) return;
    const ease = Easing.out(Easing.cubic);
    fill.value = withSequence(
      withTiming(1, { duration: 220, easing: ease }),
      withDelay(HIGHLIGHT_MS, withTiming(0, { duration: 400 })),
    );
    ring.value = withSequence(
      withTiming(1, { duration: 320, easing: ease }),
      withDelay(HIGHLIGHT_MS - 100, withTiming(0, { duration: 400 })),
    );
    pop.value = withSequence(
      withTiming(1.12, { duration: 180, easing: ease }),
      withTiming(1, { duration: 260, easing: Easing.inOut(Easing.quad) }),
    );
  }, [highlightKey, fill, ring, pop]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value,
    transform: [{ scale: 0.85 + ring.value * 0.15 }],
  }));
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const greenStyle = useAnimatedStyle(() => ({ opacity: fill.value }));

  return (
    <View style={styles.slot} accessibilityLabel={label}>
      <Animated.View style={[styles.ring, ringStyle]} pointerEvents="none" />
      <Animated.View style={[styles.pill, pillStyle]}>
        <Text style={[styles.text, styles.textSoft]}>{label}</Text>
        <Animated.View style={[styles.green, greenStyle]}>
          <Text style={[styles.text, styles.textOn]}>{label}</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { alignItems: 'center', justifyContent: 'center', padding: Space.x1_5, margin: -6 },
  ring: {
    ...StyleSheet.absoluteFill,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 164, 102, 0.35)',
  },
  pill: {
    backgroundColor: Color.bg.brandWeak,
    borderRadius: Radius.full,
    paddingHorizontal: Space.x2_5,
    paddingVertical: Space.x1,
    overflow: 'hidden',
  },
  green: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Color.bg.brandSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: Fonts.semiBold, ...Typography.caption1, lineHeight: 19 },
  textSoft: { color: Color.fg.brand },
  textOn: { color: Color.fg.onSolid },
});
