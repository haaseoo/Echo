import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Ellipse, Path, Text as SvgText } from 'react-native-svg';

import { Colors, Fonts } from '@/constants/theme';
import {
  ISLANDS,
  KOREA_MAP_COLORS,
  KOREA_MAP_VIEWBOX,
  NEIGHBOR_PATHS,
  REGIONS,
  SELECTED_OPACITY,
  TIER_OPACITY,
  tierOf,
  type RegionId,
} from '@/lib/korea-map';

type Props = {
  /** 시·도별 내 메모 개수. 없거나 0이면 칠하지 않습니다. */
  counts: Partial<Record<RegionId, number>>;
  selected: RegionId | null;
  onSelect: (region: RegionId) => void;
};

const { width: VIEW_WIDTH, height: VIEW_HEIGHT } = KOREA_MAP_VIEWBOX;

/**
 * 아카이브의 전국 지도입니다. 피그마 시안 8의 좌표계(402×874)를 화면 크기에 맞춰
 * 위쪽 기준으로 채웁니다 (화면 비율이 다르면 아래나 양옆이 조금 잘림).
 */
export function NationalMap({ counts, selected, onSelect }: Props) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const max = Math.max(0, ...Object.values(counts).map((count) => count ?? 0));

  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setSize((previous) =>
      previous?.width === width && previous.height === height ? previous : { width, height },
    );
  };

  // preserveAspectRatio="xMidYMin slice"와 같은 계산으로 라벨 위치를 맞춥니다.
  const scale = size ? Math.max(size.width / VIEW_WIDTH, size.height / VIEW_HEIGHT) : 1;
  const offsetX = size ? (size.width - VIEW_WIDTH * scale) / 2 : 0;

  return (
    <View style={styles.container} onLayout={onLayout}>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        preserveAspectRatio="xMidYMin slice"
      >
        {NEIGHBOR_PATHS.map((path) => (
          <Path key={path.slice(0, 16)} d={path} fill={KOREA_MAP_COLORS.neighbor} />
        ))}
        {REGIONS.map((region) => {
          const tier = tierOf(counts[region.id] ?? 0, max);
          const isSelected = region.id === selected && tier !== null;
          return (
            <Path
              key={region.id}
              d={region.path}
              fill={tier === null ? KOREA_MAP_COLORS.land : Colors.brand}
              fillOpacity={tier === null ? 1 : isSelected ? SELECTED_OPACITY : TIER_OPACITY[tier]}
              stroke={KOREA_MAP_COLORS.border}
              strokeWidth={1.5}
              strokeLinejoin="round"
              onPress={tier === null ? undefined : () => onSelect(region.id)}
            />
          );
        })}
        <Ellipse
          {...ISLANDS.ulleung}
          fill={KOREA_MAP_COLORS.land}
          stroke={KOREA_MAP_COLORS.border}
          strokeWidth={1}
        />
        <Circle
          cx={ISLANDS.dokdo.cx}
          cy={ISLANDS.dokdo.cy}
          r={ISLANDS.dokdo.r}
          fill={KOREA_MAP_COLORS.dokdo}
        />
        <SvgText
          x={ISLANDS.dokdo.label.x}
          y={ISLANDS.dokdo.label.y}
          fontSize={11}
          fontFamily={Fonts.regular}
          fill={KOREA_MAP_COLORS.label}
        >
          독도
        </SvgText>
      </Svg>

      {size &&
        REGIONS.map((region) => {
          const count = counts[region.id] ?? 0;
          if (count <= 0) return null;
          const isSelected = region.id === selected;
          const height = isSelected ? 40 : 36;
          return (
            <Pressable
              key={region.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${region.fullName} 메모 ${count}개`}
              onPress={() => onSelect(region.id)}
              style={[
                styles.pill,
                {
                  height,
                  borderRadius: height / 2,
                  left: offsetX + region.label.x * scale - PILL_WIDTH / 2,
                  top: region.label.y * scale - height / 2,
                  backgroundColor: isSelected ? Colors.brand : '#111111',
                  zIndex: isSelected ? 2 : 1,
                },
              ]}
            >
              <Text style={styles.pillLabel}>
                {region.name}
                {'  '}
                {count}
              </Text>
            </Pressable>
          );
        })}
    </View>
  );
}

const PILL_WIDTH = 80;

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFill, backgroundColor: KOREA_MAP_COLORS.sea },
  pill: {
    position: 'absolute',
    width: PILL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  pillLabel: { color: '#FFFFFF', fontFamily: Fonts.semiBold, fontSize: 15 },
});
