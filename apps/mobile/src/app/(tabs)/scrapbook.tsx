import { MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NationalMap } from '@/components/national-map';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { SAMPLE_REGIONS, shortDate, type RegionSummary } from '@/lib/archive-regions';
import { REGIONS, TIER_OPACITY, type RegionId } from '@/lib/korea-map';

const INK = '#111111';
const SECONDARY = '#6B6B6B';
const DIVIDER = '#E8E8E8';
const BRAND_SOFT = '#E6F6EE';
const BRAND_TEXT = '#00804F';

type Source = 'mine' | 'scrap';
type ViewMode = 'map' | 'list';

/**
 * 아카이브 (피그마 「전국 지도 모양 8」 기준).
 * 내 메모를 시·도별로 전국 지도에 보여 줍니다. 서버 기능이 아직 없어 개발 빌드에서만 예시 데이터를 씁니다.
 * 스크랩과 목록 보기는 준비 중입니다.
 */
export default function ArchiveScreen() {
  const regions: readonly RegionSummary[] = __DEV__ ? SAMPLE_REGIONS : [];
  const [source, setSource] = useState<Source>('mine');
  const [view, setView] = useState<ViewMode>('map');
  const [selected, setSelected] = useState<RegionId | null>(
    () => [...regions].sort((a, b) => b.count - a.count)[0]?.region ?? null,
  );

  const counts = Object.fromEntries(regions.map((item) => [item.region, item.count]));
  const total = regions.reduce((sum, item) => sum + item.count, 0);
  const summary = regions.find((item) => item.region === selected) ?? null;
  const showMap = source === 'mine' && view === 'map';

  return (
    <View style={styles.container}>
      {showMap && <NationalMap counts={counts} selected={selected} onSelect={setSelected} />}

      <SafeAreaView edges={['top']} style={styles.top}>
        <Segmented
          options={[
            { value: 'mine', label: '내 메모' },
            { value: 'scrap', label: '스크랩' },
          ]}
          value={source}
          onChange={setSource}
          style={styles.sourceTabs}
        />
        <View style={styles.row}>
          <View style={styles.period}>
            <Text style={styles.periodText}>전체 기간 · 메모 {total}</Text>
          </View>
          <Segmented
            options={[
              { value: 'map', label: '지도' },
              { value: 'list', label: '목록' },
            ]}
            value={view}
            onChange={setView}
            small
          />
        </View>
        {__DEV__ && regions.length > 0 && <Text style={styles.sample}>개발용 예시 데이터</Text>}
      </SafeAreaView>

      <View style={styles.bottom} pointerEvents="box-none">
        {showMap && regions.length > 0 && <Legend />}
        <View style={styles.card}>
          {!showMap ? (
            <Text style={styles.hint}>준비 중이에요.</Text>
          ) : summary ? (
            <RegionCard summary={summary} />
          ) : (
            <Text style={styles.hint}>지역별로 모아 보는 기능은 준비 중이에요.</Text>
          )}
        </View>
      </View>
    </View>
  );
}

function RegionCard({ summary }: { summary: RegionSummary }) {
  const region = REGIONS.find((item) => item.id === summary.region);
  return (
    <>
      <View style={styles.cardHeader}>
        <View style={styles.cardTitle}>
          <MapPin size={16} color={SECONDARY} strokeWidth={2} />
          <Text style={styles.cardRegion}>{region?.name}</Text>
        </View>
        <Text style={styles.meta}>메모 {summary.count}</Text>
      </View>
      {summary.districts.map((district, index) => (
        <View
          key={district.name}
          style={[styles.district, index > 0 && { borderTopWidth: 1, borderTopColor: DIVIDER }]}
        >
          <Text style={styles.districtName}>{district.name}</Text>
          <Text style={styles.meta}>
            메모 {district.count} · {shortDate(district.lastAt)}
          </Text>
        </View>
      ))}
      <Text style={styles.hint}>다른 지역을 누르면 바꿔 볼 수 있어요</Text>
    </>
  );
}

function Legend() {
  return (
    <View style={styles.legend}>
      <View style={[styles.legendBox, { opacity: TIER_OPACITY[0] }]} />
      <Text style={styles.legendText}>적음</Text>
      <View style={[styles.legendBox, { opacity: TIER_OPACITY[1] }]} />
      <View style={[styles.legendBox, { opacity: TIER_OPACITY[2] }]} />
      <Text style={styles.legendText}>많음</Text>
    </View>
  );
}

type SegmentedProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  small?: boolean;
  style?: object;
};

/** 전환 버튼: 흰 알약 안에 두 칸, 선택된 칸은 그린 배경 + 그린 글자 (디자인 규칙 컴포넌트) */
function Segmented<T extends string>({
  options,
  value,
  onChange,
  small,
  style,
}: SegmentedProps<T>) {
  return (
    <View style={[styles.segmented, { height: small ? 36 : 44 }, style]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              small ? styles.segmentSmall : styles.segmentLarge,
              active && { backgroundColor: BRAND_SOFT },
            ]}
          >
            <Text
              style={[
                styles.segmentLabel,
                { color: active ? BRAND_TEXT : SECONDARY, fontSize: small ? 14 : 15 },
                active && { fontFamily: Fonts.semiBold },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2F2F2' },
  top: { paddingHorizontal: 26, gap: 12 },
  sourceTabs: { marginTop: Spacing.two },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  period: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  periodText: { fontFamily: Fonts.semiBold, fontSize: 14, color: INK },
  sample: { fontFamily: Fonts.regular, fontSize: 12, color: SECONDARY },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  segment: { alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  segmentLarge: { flex: 1 },
  segmentSmall: { paddingHorizontal: 14 },
  segmentLabel: { fontFamily: Fonts.regular },
  bottom: {
    position: 'absolute',
    left: 26,
    right: 26,
    // iOS 탭 바가 화면 위에 떠 있으므로 그 위에 둡니다 (지도 탭과 같은 높이).
    bottom: 100,
    gap: 22,
  },
  legend: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 6 },
  legendBox: { width: 14, height: 14, borderRadius: 4, backgroundColor: Colors.brand },
  legendText: { fontFamily: Fonts.regular, fontSize: 12, color: SECONDARY },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardRegion: { fontFamily: Fonts.regular, fontSize: 14, color: SECONDARY },
  district: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  districtName: { fontFamily: Fonts.regular, fontSize: 17, color: INK },
  meta: { fontFamily: Fonts.regular, fontSize: 13, color: SECONDARY },
  hint: { fontFamily: Fonts.regular, fontSize: 13, color: SECONDARY },
});
