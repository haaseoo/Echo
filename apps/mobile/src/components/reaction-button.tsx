import type { ReactionKind } from '@echo/shared';
import { HeartHandshake, PawPrint, Rose, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Color, Fonts, Space, Typography } from '@/constants/theme';
import { REACTION_LABELS, REACTION_MOTIONS } from '@/lib/reactions';

const ICONS: Record<ReactionKind, LucideIcon> = {
  hug_heart: HeartHandshake,
  paw: PawPrint,
  rose: Rose,
};

/** 보이는 버튼 높이 36px에 위아래 4px씩 더해 터치 영역을 44px로 맞춥니다. */
const HEIGHT = 36;
const TOUCH_SLOP = (44 - HEIGHT) / 2;
const EASING = Easing.out(Easing.quad);

type Props = {
  kind: ReactionKind;
  count: number;
  selected: boolean;
  onPress: () => void;
};

/**
 * 메모 상세의 반응 버튼. 반응을 남길 때 종류마다 다른 모션을 보여 주고, 취소할 때는 색만 바뀝니다.
 * 기기의 '동작 줄이기'가 켜져 있으면 모션을 생략합니다. 키보드·스위치 제어 포커스는 테두리로 표시합니다.
 */
export function ReactionButton({ kind, count, selected, onPress }: Props) {
  const Icon = ICONS[kind];
  const reduceMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const scale = useSharedValue(1);
  const rotate = useSharedValue(0);
  const translateY = useSharedValue(0);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value },
      { rotate: `${rotate.value}deg` },
      { scale: scale.value },
    ],
  }));

  const play = () => {
    const steps = REACTION_MOTIONS[kind];
    const run = (pick: (index: number) => number) =>
      withSequence(
        ...steps.map((item, index) =>
          withTiming(pick(index), { duration: item.duration, easing: EASING }),
        ),
      );
    scale.value = run((index) => steps[index]!.scale);
    rotate.value = run((index) => steps[index]!.rotate);
    translateY.value = run((index) => steps[index]!.translateY);
  };

  const press = () => {
    // 남길 때만 움직입니다. 서버 응답으로 상태가 바뀔 때는 움직이지 않습니다.
    if (!selected && !reduceMotion) play();
    onPress();
  };

  const color = selected ? Color.fg.onSolid : Color.fg.neutral;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${REACTION_LABELS[kind]} ${count}개`}
      onPress={press}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      hitSlop={{ top: TOUCH_SLOP, bottom: TOUCH_SLOP }}
      style={[styles.button, selected && styles.selected]}
    >
      {focused && <View pointerEvents="none" style={styles.focusRing} />}
      <Animated.View style={iconStyle}>
        <Icon size={18} color={color} strokeWidth={2} />
      </Animated.View>
      <Text style={[styles.count, { color }]}>{count}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.x1_5,
    height: HEIGHT,
    paddingHorizontal: Space.x3,
    borderRadius: HEIGHT / 2,
    backgroundColor: Color.bg.neutralWeak,
  },
  selected: { backgroundColor: Color.bg.neutralSolid },
  /** 버튼 바깥 2px 간격의 테두리. 밝은 바탕 위에서 짙은 그린 글자색이라 대비가 충분합니다. */
  focusRing: {
    position: 'absolute',
    top: -4,
    bottom: -4,
    left: -4,
    right: -4,
    borderRadius: HEIGHT / 2 + 4,
    borderWidth: 2,
    borderColor: Color.stroke.brandStrong,
  },
  /**
   * 숫자가 바뀌어도 버튼 폭이 그대로이도록 숫자 폭을 고정하고(tabular-nums) 두 자리만큼 자리를 둡니다.
   * 폭이 바뀌면 오른쪽 버튼들이 옆으로 밀립니다.
   */
  count: {
    fontFamily: Fonts.semiBold,
    ...Typography.label1,
    fontVariant: ['tabular-nums'],
    minWidth: 18,
    textAlign: 'center',
  },
});
