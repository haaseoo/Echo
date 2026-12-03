import { useLayoutEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Color, Fonts, Typography } from '@/constants/theme';
import {
  ISLANDS,
  KOREA_MAP_COLORS,
  KOREA_MAP_VIEWBOX,
  NEIGHBOR_PATHS,
  REGIONS,
  type RegionId,
} from '@/lib/korea-map';
import {
  CELL_PITCH,
  DOT_RADIUS,
  dotsToPath,
  memoDots,
  REGION_CELLS,
  ULLEUNG_CELL,
  type Cell,
} from '@/lib/korea-map-cells';

type Props = {
  /** 시·도별 메모 개수 (내 메모 또는 스크랩). 없거나 0이면 칠하지 않습니다. */
  counts: Partial<Record<RegionId, number>>;
  selected: RegionId | null;
  onSelect: (region: RegionId) => void;
};

const { width: VIEW_WIDTH, height: VIEW_HEIGHT } = KOREA_MAP_VIEWBOX;

/** 확대 범위. 1은 처음 크기(전국이 다 보임)입니다. */
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
/** 처음 크기에서도 화면 크기의 이 비율만큼은 옆·위로 옮겨 볼 수 있습니다. */
const PAN_SLACK = 0.25;

type Camera = { zoom: number; x: number; y: number };
const START_CAMERA: Camera = { zoom: 1, x: 0, y: 0 };

/** 남한 맨 위 칸의 가운데 y (시안 좌표) */
const KOREA_TOP = Math.min(
  ...Object.values(REGION_CELLS).flatMap((cells) => cells.map((cell) => cell.y)),
);

const clamp = (value: number, min: number, max: number) => {
  'worklet';
  return Math.min(max, Math.max(min, value));
};

/**
 * 아카이브의 전국 지도입니다 (피그마 「전국 지도 모양 1 - 점 지도」).
 * 두 손가락으로 확대·축소하고 한 손가락으로 대략 옮겨 볼 수 있습니다.
 * 나라 전체를 같은 크기의 회색 점으로 그리고, 메모가 있는 곳은 그린 점 덩어리로 칠합니다 (많을수록 넓게).
 * 시안 좌표계(402×874)를 화면 크기에 맞춰 위쪽 기준으로 채웁니다 (화면 비율이 다르면 아래나 양옆이 조금 잘림).
 */
export function NationalMap({ counts, selected, onSelect }: Props) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  // 회색 점 하나와 메모가 있는 시·도별 그린 점을 각각 path 하나로 묶습니다. 개수가 바뀔 때만 다시 계산합니다.
  const countsKey = JSON.stringify(counts);
  const dots = useMemo(() => {
    const green = memoDots(JSON.parse(countsKey) as Props['counts']);
    const taken = new Set(Object.values(green).flat());
    const grey = Object.values(REGION_CELLS)
      .flat()
      .filter((cell) => !taken.has(cell));
    return {
      grey: dotsToPath([...grey, ULLEUNG_CELL], DOT_RADIUS),
      green: (Object.entries(green) as [RegionId, Cell[]][]).map(
        ([id, cells]) => [id, dotsToPath(cells, DOT_RADIUS)] as const,
      ),
    };
  }, [countsKey]);

  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setSize((previous) =>
      previous?.width === width && previous.height === height ? previous : { width, height },
    );
  };

  // 시안 좌표계를 화면 너비·높이를 모두 덮게 키우고 위쪽에 맞춥니다 (xMidYMin slice와 같은 계산).
  const scale = size ? Math.max(size.width / VIEW_WIDTH, size.height / VIEW_HEIGHT) : 1;
  const offsetX = size ? (size.width - VIEW_WIDTH * scale) / 2 : 0;

  const width = size?.width ?? 0;
  const height = size?.height ?? 0;

  // 확정된 확대·이동. SVG는 이 값으로 다시 그려서 확대해도 점이 선명합니다.
  const [camera, setCamera] = useState<Camera>(START_CAMERA);
  const committed = useSharedValue<Camera>(START_CAMERA);
  // 손가락을 대고 있는 동안의 확대·이동. 이때는 이미 그린 화면을 늘려서 보여 주고, 손을 떼면 확정합니다.
  const zoom = useSharedValue(1);
  const panX = useSharedValue(0);
  const panY = useSharedValue(0);
  const start = useSharedValue<Camera>(START_CAMERA);

  useLayoutEffect(() => {
    committed.value = camera;
  }, [camera, committed]);

  // 한반도 위쪽(북한·중국)으로는 넘어가지 않게, 맨 위 점이 처음 위치보다 아래로 내려오지 못하게 합니다.
  // 옆과 아래는 확대한 만큼 + 여유분까지 옮길 수 있습니다 (아래 카드에 가린 남쪽을 보기 위해).
  const topY = (KOREA_TOP - CELL_PITCH / 2) * scale;
  const limitPan = () => {
    'worklet';
    const z = zoom.value;
    const maxX = ((z - 1) * width) / 2 + width * PAN_SLACK;
    const maxDown = (z - 1) * (height / 2 - topY);
    const maxUp = ((z - 1) * height) / 2 + height * PAN_SLACK;
    panX.value = clamp(panX.value, -maxX, maxX);
    panY.value = clamp(panY.value, -maxUp, Math.max(0, maxDown));
  };

  const commit = (next: Camera) => setCamera(next);
  const begin = () => {
    'worklet';
    start.value = { zoom: zoom.value, x: panX.value, y: panY.value };
  };
  const finish = () => {
    'worklet';
    scheduleOnRN(commit, { zoom: zoom.value, x: panX.value, y: panY.value });
  };

  const pinch = usePinchGesture({
    onBegin: begin,
    onUpdate: (event) => {
      zoom.value = clamp(start.value.zoom * event.scale, MIN_ZOOM, MAX_ZOOM);
      limitPan();
    },
    onFinalize: finish,
  });
  const pan = usePanGesture({
    minDistance: 8,
    onBegin: begin,
    onUpdate: (event) => {
      panX.value = start.value.x + event.translationX;
      panY.value = start.value.y + event.translationY;
      limitPan();
    },
    onFinalize: finish,
  });
  const gesture = useSimultaneousGestures(pinch, pan);

  // 확정된 화면을 기준으로, 지금 손가락 위치까지의 차이만큼만 늘리고 옮깁니다.
  const liveStyle = useAnimatedStyle(() => {
    const k = zoom.value / committed.value.zoom;
    return {
      transform: [
        { translateX: panX.value - k * committed.value.x },
        { translateY: panY.value - k * committed.value.y },
        { scale: k },
      ],
    };
  });

  // 시안 좌표 → 화면 좌표. 화면 가운데를 기준으로 확대하고 이동합니다.
  const unit = camera.zoom * scale;
  const shiftX = camera.zoom * offsetX + ((1 - camera.zoom) * width) / 2 + camera.x;
  const shiftY = ((1 - camera.zoom) * height) / 2 + camera.y;

  return (
    <View style={styles.container} onLayout={onLayout}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[StyleSheet.absoluteFill, liveStyle]}>
          {size && (
            <Svg width={width} height={height}>
              <G transform={`matrix(${unit} 0 0 ${unit} ${shiftX} ${shiftY})`}>
                {NEIGHBOR_PATHS.map((path) => (
                  <Path key={path.slice(0, 16)} d={path} fill={KOREA_MAP_COLORS.neighbor} />
                ))}
                <Path d={dots.grey} fill={KOREA_MAP_COLORS.cell} />
                {dots.green.map(([id, d]) => (
                  <Path key={id} d={d} fill={Color.bg.brandSolid} onPress={() => onSelect(id)} />
                ))}
                <Circle
                  cx={ISLANDS.dokdo.cx}
                  cy={ISLANDS.dokdo.cy}
                  r={ISLANDS.dokdo.r}
                  fill={KOREA_MAP_COLORS.dokdo}
                />
              </G>
              {/* 독도 라벨은 확대해도 글자 크기를 그대로 둡니다. */}
              <SvgText
                x={unit * ISLANDS.dokdo.label.x + shiftX}
                y={unit * ISLANDS.dokdo.label.y + shiftY}
                fontSize={11}
                fontFamily={Fonts.regular}
                fill={KOREA_MAP_COLORS.label}
              >
                독도
              </SvgText>
            </Svg>
          )}

          {size &&
            REGIONS.map((region) => {
              const count = counts[region.id] ?? 0;
              if (count <= 0) return null;
              return (
                <RegionPill
                  key={region.id}
                  name={region.name}
                  fullName={region.fullName}
                  count={count}
                  selected={region.id === selected}
                  left={unit * region.label.x + shiftX - PILL_WIDTH / 2}
                  top={unit * region.label.y + shiftY - PILL_HEIGHT / 2}
                  zoom={zoom}
                  committed={committed}
                  onPress={() => onSelect(region.id)}
                />
              );
            })}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

type PillProps = {
  name: string;
  fullName: string;
  count: number;
  selected: boolean;
  left: number;
  top: number;
  zoom: SharedValue<number>;
  committed: SharedValue<Camera>;
  onPress: () => void;
};

/** 지역 라벨. 지도와 함께 움직이지만 확대해도 글자 크기는 그대로 둡니다. */
function RegionPill({
  name,
  fullName,
  count,
  selected,
  left,
  top,
  zoom,
  committed,
  onPress,
}: PillProps) {
  // 손가락을 대고 있는 동안 지도가 늘어나는 만큼 라벨은 거꾸로 줄여 크기를 유지합니다.
  const keepSize = useAnimatedStyle(() => ({
    transform: [{ scale: committed.value.zoom / zoom.value }],
  }));
  return (
    <Animated.View style={[styles.pillSlot, { left, top, zIndex: selected ? 2 : 1 }, keepSize]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${fullName} 메모 ${count}개`}
        onPress={onPress}
        style={[styles.pill, { backgroundColor: selected ? Color.bg.neutralSolid : '#FFFFFF' }]}
      >
        <Text style={[styles.pillLabel, selected && styles.pillLabelSelected]}>
          {name}{' '}
          <Text style={[styles.pillCount, selected && styles.pillLabelSelected]}>{count}</Text>
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const PILL_WIDTH = 76;
const PILL_HEIGHT = 32;
const INK = Color.fg.neutral;

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFill, backgroundColor: KOREA_MAP_COLORS.sea },
  pillSlot: { position: 'absolute', width: PILL_WIDTH, height: PILL_HEIGHT },
  pill: {
    flex: 1,
    borderRadius: PILL_HEIGHT / 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  pillLabel: { color: INK, fontFamily: Fonts.semiBold, ...Typography.label2 },
  pillCount: { color: Color.fg.brandVivid },
  pillLabelSelected: { color: '#FFFFFF' },
});
