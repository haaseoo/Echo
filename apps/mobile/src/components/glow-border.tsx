import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Color, Radius } from '@/constants/theme';

/** 테두리 두께 */
const WIDTH = 2;
/** 한 바퀴 도는 시간 */
const PERIOD_MS = 3200;
/**
 * 옅은 브랜드 그린 바탕에 진한 브랜드 그린 빛 한 줄이 테두리를 따라 돕니다 (2026-12-04).
 * 노란 기가 도는 연두는 앱의 청록 기 그린과 섞여 탁해 보여 브랜드 그린 한 가지로 맞춥니다.
 */
const BASE = Color.bg.brandWeak;
const COLORS = [BASE, BASE, Color.bg.brandSolid, BASE, BASE];

/**
 * 색이 돌아가는 테두리 (칸 메모 목록에서 반응이 가장 많은 메모).
 * 카드 뒤에 대각선 길이만큼 큰 그라디언트 판을 두고 돌리며, 카드가 가운데를 가려 테두리만 보입니다.
 * 동작 줄이기를 켠 사용자에게는 돌리지 않고 멈춘 그라디언트만 보여 줍니다.
 */
export function GlowBorder({ children }: { children: ReactNode }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const reduceMotion = useReducedMotion();
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    rotation.value = withRepeat(
      withTiming(360, { duration: PERIOD_MS, easing: Easing.linear }),
      -1,
      false,
    );
  }, [reduceMotion, rotation]);

  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  };
  const side = Math.ceil(Math.hypot(size.width, size.height));

  return (
    <View style={styles.outer} onLayout={onLayout}>
      {side > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.plate,
            {
              width: side,
              height: side,
              left: (size.width - side) / 2,
              top: (size.height - side) / 2,
            },
            spin,
          ]}
        >
          <Svg width={side} height={side}>
            <Defs>
              <LinearGradient id="glow" x1="0" y1="0" x2="1" y2="0">
                {COLORS.map((color, index) => (
                  <Stop key={index} offset={index / (COLORS.length - 1)} stopColor={color} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect width={side} height={side} fill="url(#glow)" />
          </Svg>
        </Animated.View>
      )}
      <View style={styles.inner}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderRadius: Radius.card,
    padding: WIDTH,
    overflow: 'hidden',
    backgroundColor: BASE,
  },
  plate: { position: 'absolute' },
  inner: {
    borderRadius: Radius.card - WIDTH,
    overflow: 'hidden',
    backgroundColor: Color.bg.layerDefault,
  },
});
