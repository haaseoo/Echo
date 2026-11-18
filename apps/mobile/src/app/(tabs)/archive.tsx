import type { ArchiveItem, ArchiveKind } from '@echo/shared';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  Bookmark,
  List,
  Map as MapIcon,
  MapPin,
  Pencil,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NationalMap } from '@/components/national-map';
import { Colors, Fonts, Palette } from '@/constants/theme';
import { api } from '@/lib/api';
import {
  dayTitle,
  footerLabel,
  groupBy,
  monthTitle,
  remainingLabel,
  summarizeRegions,
  type RegionSummary,
} from '@/lib/archive';
import { dayLabel } from '@/lib/dates';
import { REGIONS, type RegionId } from '@/lib/korea-map';

const SECONDARY = Palette.textSecondary;
const DIVIDER = Palette.divider;
/** 전국 지도 화면의 바탕 (피그마 「전국 지도 모양 1 - 점 지도」) */
const MAP_BACKGROUND = Palette.subtle;
/** 탭 바가 화면 위에 떠 있으므로 목록 끝을 그 위로 올립니다. */
const TAB_BAR_SPACE = 120;
/** 지도는 내 메모 전체를 셉니다. 너무 많으면 여기까지만 받습니다. */
const MAP_PAGE_LIMIT = 10;

type ViewMode = 'map' | 'list';

const DESCRIPTIONS: Record<ArchiveKind, string> = {
  own: '내가 남긴 메모예요. 공개가 끝나도 나에게는 계속 보여요.',
  scrap: '원래 메모가 사라져도 여기에 남아요.\n내 메모도 스크랩할 수 있어요.',
};

/**
 * 아카이브 (피그마 「아카이브 - 내 메모 · 목록」, 「아카이브 - 스크랩」, 「전국 지도 모양 1 - 점 지도」).
 * 내 메모는 지도와 목록으로, 스크랩은 목록으로 봅니다. 서버의 개인 보관함 API만 씁니다.
 */
export default function ArchiveScreen() {
  const router = useRouter();
  const [kind, setKind] = useState<ArchiveKind>('own');
  const [view, setView] = useState<ViewMode>('map');
  const own = useArchive('own', MAP_PAGE_LIMIT);
  const scrap = useArchive('scrap', 1);
  const current = kind === 'own' ? own : scrap;
  const showMap = kind === 'own' && view === 'map';

  // 탭으로 돌아올 때마다 새로 받습니다 (새 메모, 스크랩 변경 반영).
  const reloadOwn = own.reload;
  const reloadScrap = scrap.reload;
  useFocusEffect(
    useCallback(() => {
      reloadOwn();
      reloadScrap();
    }, [reloadOwn, reloadScrap]),
  );

  const regions = useMemo(() => summarizeRegions(own.items), [own.items]);
  const counts = useMemo(
    () => Object.fromEntries(regions.map((item) => [item.region, item.count])),
    [regions],
  );
  // 처음에는 전체 요약을 보여 주고, 지역을 누르면 그 지역을 자세히 봅니다 (피그마 「지도 (전국)」→「지역 선택」).
  const [picked, setPicked] = useState<RegionId | null>(null);
  const selected = picked && counts[picked] ? picked : null;
  const summary = regions.find((item) => item.region === selected) ?? null;
  const goToMap = () => router.navigate('/');

  const openMemo = (item: ArchiveItem) => {
    if (item.memoId) router.push({ pathname: '/memo', params: { id: item.memoId } });
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">
          아카이브
        </Text>
        {kind === 'own' && (
          <IconToggle
            options={[
              { value: 'map', label: '지도로 보기', icon: MapIcon },
              { value: 'list', label: '목록으로 보기', icon: List },
            ]}
            value={view}
            onChange={setView}
          />
        )}
      </View>
      <Segmented
        options={[
          { value: 'own', label: '내 메모' },
          { value: 'scrap', label: '스크랩' },
        ]}
        value={kind}
        onChange={setKind}
      />
    </View>
  );
  // 목록에서는 설명 문구만 목록과 함께 스크롤되고, 제목·전환 버튼은 위에 고정됩니다.
  const listIntro =
    current.items.length > 0 ? (
      <Text style={[styles.description, styles.listIntro]}>{DESCRIPTIONS[kind]}</Text>
    ) : undefined;

  const ownEmpty = kind === 'own' && own.state === 'ready' && own.items.length === 0;
  if (showMap && !ownEmpty) {
    return (
      <View style={styles.mapContainer}>
        <NationalMap counts={counts} selected={selected} onSelect={setPicked} />
        <SafeAreaView edges={['top']} pointerEvents="box-none">
          {header}
        </SafeAreaView>
        <View style={styles.bottom} pointerEvents="box-none">
          <View style={styles.regionCard}>
            {summary ? (
              <RegionCard summary={summary} />
            ) : regions.length > 0 ? (
              <AllRegionsCard regions={regions} />
            ) : (
              <Text style={styles.hint}>
                {own.state === 'loading'
                  ? '불러오는 중…'
                  : own.state === 'error'
                    ? '불러오지 못했어요. 다시 들어와 주세요.'
                    : '메모를 남기면 지역별로 모여요.'}
              </Text>
            )}
          </View>
        </View>
      </View>
    );
  }

  const now = new Date();
  const sections = groupBy(current.items, (item) =>
    kind === 'own' ? dayTitle(item.date, now) : monthTitle(item.date, now),
  );

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      {/* 아카이브 제목, 보기 전환, 내 메모/스크랩 전환은 스크롤해도 위에 고정 */}
      <View style={styles.fixedHeader}>{header}</View>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listIntro}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        renderItem={({ item }) => <ArchiveCard item={item} now={now} onPress={openMemo} />}
        ItemSeparatorComponent={() => <View style={styles.gap} />}
        ListEmptyComponent={
          current.state === 'ready' ? (
            <EmptyState kind={kind} onPress={goToMap} />
          ) : (
            <Text style={styles.empty}>
              {current.state === 'loading'
                ? '불러오는 중…'
                : '불러오지 못했어요. 다시 들어와 주세요.'}
            </Text>
          )
        }
        ListFooterComponent={
          current.loadingMore ? (
            <ActivityIndicator style={styles.more} color={SECONDARY} />
          ) : undefined
        }
        onEndReached={current.loadMore}
        onEndReachedThreshold={0.5}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
      />
    </SafeAreaView>
  );
}

/**
 * 보관함 목록을 받습니다. firstPages만큼은 처음부터 이어 받고(지도용), 나머지는 끝까지 내리면 더 받습니다.
 */
function useArchive(kind: ArchiveKind, firstPages: number) {
  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const generation = useRef(0);

  const reload = useCallback(() => {
    const run = ++generation.current;
    void (async () => {
      try {
        let next: string | undefined;
        const loaded: ArchiveItem[] = [];
        for (let page = 0; page < firstPages; page += 1) {
          const result = await api.listArchive(kind, next, firstPages > 1 ? 50 : 20);
          loaded.push(...result.items);
          next = result.nextCursor ?? undefined;
          if (!next) break;
        }
        if (run !== generation.current) return;
        setItems(loaded);
        setCursor(next ?? null);
        setState('ready');
      } catch {
        if (run !== generation.current) return;
        setState((previous) => (previous === 'ready' ? 'ready' : 'error'));
      }
    })();
  }, [kind, firstPages]);

  const loadMore = useCallback(() => {
    if (!cursor || loadingMore) return;
    const run = generation.current;
    setLoadingMore(true);
    api
      .listArchive(kind, cursor)
      .then((result) => {
        if (run !== generation.current) return;
        setItems((previous) => [...previous, ...result.items]);
        setCursor(result.nextCursor);
      })
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  }, [kind, cursor, loadingMore]);

  useEffect(() => () => void (generation.current += 1), []);

  return { items, state, reload, loadMore, loadingMore };
}

function ArchiveCard({
  item,
  now,
  onPress,
}: {
  item: ArchiveItem;
  now: Date;
  onPress: (item: ArchiveItem) => void;
}) {
  return (
    <Pressable
      accessibilityRole={item.memoId ? 'button' : undefined}
      disabled={!item.memoId}
      onPress={() => onPress(item)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View style={styles.place}>
          <MapPin size={16} color={SECONDARY} strokeWidth={2} />
          <Text style={styles.placeText} numberOfLines={1}>
            {item.placeName ?? '어딘가'}
          </Text>
        </View>
        {item.kind === 'scrap' ? (
          <Bookmark size={20} color={Colors.brand} fill={Colors.brand} strokeWidth={2} />
        ) : item.status === 'live' && item.expiresAt ? (
          <View style={styles.chip}>
            <Text style={styles.chipText}>공개 중 · {remainingLabel(item.expiresAt, now)}</Text>
          </View>
        ) : (
          <View style={[styles.chip, styles.chipMuted]}>
            <Text style={[styles.chipText, styles.chipTextMuted]}>
              {item.status === 'review' ? '검토 중' : '공개 종료'}
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.body}>{item.body}</Text>
      <Text style={styles.meta}>{footerLabel(item, now)}</Text>
    </Pressable>
  );
}

function RegionCard({ summary }: { summary: RegionSummary }) {
  const region = REGIONS.find((item) => item.id === summary.region);
  return (
    <>
      <View style={styles.cardTop}>
        <View style={styles.place}>
          <MapPin size={16} color={SECONDARY} strokeWidth={2} />
          <Text style={styles.placeText}>{region?.name}</Text>
        </View>
        <Text style={styles.meta}>메모 {summary.count}</Text>
      </View>
      {summary.districts.slice(0, 3).map((district, index) => (
        <View
          key={district.name}
          style={[styles.district, index > 0 && { borderTopWidth: 1, borderTopColor: DIVIDER }]}
        >
          <Text style={styles.districtName}>{district.name}</Text>
          <Text style={styles.meta}>
            메모 {district.count} · {dayLabel(district.lastAt, new Date())}
          </Text>
        </View>
      ))}
      <Text style={styles.hint}>지역을 누르면 더 가까이 보여요</Text>
    </>
  );
}

/** 지역을 고르기 전: 전체 메모 수와 지역별 메모 수 (피그마 「아카이브 - 내 메모 · 지도 (전국)」) */
function AllRegionsCard({ regions }: { regions: RegionSummary[] }) {
  const sorted = [...regions].sort((a, b) => b.count - a.count);
  const total = sorted.reduce((sum, item) => sum + item.count, 0);
  return (
    <>
      <View style={styles.cardTop}>
        <View style={styles.place}>
          <MapPin size={16} color={SECONDARY} strokeWidth={2} />
          <Text style={styles.placeText}>전체</Text>
        </View>
        <Text style={styles.meta}>메모 {total}</Text>
      </View>
      {sorted.slice(0, 4).map((item) => (
        <View key={item.region} style={[styles.district, styles.districtDivider]}>
          <Text style={styles.districtName}>
            {REGIONS.find((region) => region.id === item.region)?.name}
          </Text>
          <Text style={styles.meta}>메모 {item.count}</Text>
        </View>
      ))}
      <Text style={styles.hint}>지역을 누르면 더 가까이 보여요</Text>
    </>
  );
}

/** 아카이브 빈 화면 (피그마 「아카이브 - 내 메모 · 빈 화면」「아카이브 - 스크랩 · 빈 화면」) */
function EmptyState({ kind, onPress }: { kind: ArchiveKind; onPress: () => void }) {
  const own = kind === 'own';
  const Icon = own ? Pencil : Bookmark;
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Icon size={26} color={SECONDARY} strokeWidth={2} />
      </View>
      <Text style={styles.emptyTitle}>
        {own ? '아직 남긴 메모가 없어요' : '스크랩한 메모가 없어요'}
      </Text>
      <Text style={styles.emptyText}>
        {own
          ? '지금 있는 곳에서 첫 메모를 남겨 보세요.\n공개가 끝나도 아카이브에는 계속 남아요.'
          : '마음에 드는 메모를 북마크 하면 여기에 모여요.'}
      </Text>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.emptyButton}>
        <Text style={styles.emptyButtonLabel}>{own ? '메모 남기러 가기' : '스크랩 하러 가기'}</Text>
      </Pressable>
    </View>
  );
}

/** 보기 전환 (아이콘): 흰 알약 안에 아이콘 두 칸, 선택된 칸은 짙은 회색 (피그마 「보기 전환 (아이콘)」) */
function IconToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.iconToggle}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={[styles.iconSegment, active && { backgroundColor: Palette.primary }]}
          >
            <option.icon
              size={18}
              color={active ? Palette.textOnPrimary : SECONDARY}
              strokeWidth={2}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

type SegmentedProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
};

/** 전환 버튼: 흰 알약 안에 두 칸, 선택된 칸은 연한 회색 바탕 + 검정 글자 (피그마 「전환」) */
function Segmented<T extends string>({ options, value, onChange, style }: SegmentedProps<T>) {
  return (
    <View style={[styles.segmented, style]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, active && { backgroundColor: Palette.subtle }]}
          >
            <Text
              style={[
                styles.segmentLabel,
                { color: active ? Palette.text : SECONDARY },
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
  container: { flex: 1, backgroundColor: Palette.background },
  mapContainer: { flex: 1, backgroundColor: MAP_BACKGROUND },
  header: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 40,
  },
  title: { fontFamily: Fonts.semiBold, fontSize: 26, letterSpacing: -0.52, color: Palette.text },
  description: { fontFamily: Fonts.regular, fontSize: 14, lineHeight: 21, color: SECONDARY },
  fixedHeader: { backgroundColor: Palette.background, paddingBottom: 4, zIndex: 1 },
  listIntro: { paddingHorizontal: 20, paddingTop: 10 },
  list: { paddingBottom: TAB_BAR_SPACE },
  sectionTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 16,
    color: SECONDARY,
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 12,
  },
  gap: { height: 14 },
  empty: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    color: SECONDARY,
    textAlign: 'center',
    paddingTop: 60,
  },
  more: { paddingVertical: 20 },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: 999,
    backgroundColor: Palette.surface,
  },
  segment: {
    flex: 1,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  segmentLabel: { fontFamily: Fonts.regular, fontSize: 15 },
  iconToggle: {
    flexDirection: 'row',
    padding: 3,
    gap: 2,
    borderRadius: 999,
    backgroundColor: Palette.surface,
  },
  iconSegment: {
    width: 36,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: { alignItems: 'center', paddingTop: 160, paddingHorizontal: 20 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontFamily: Fonts.semiBold, fontSize: 17, lineHeight: 26, color: Palette.text },
  emptyText: {
    marginTop: 6,
    fontFamily: Fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: SECONDARY,
    textAlign: 'center',
  },
  emptyButton: {
    marginTop: 20,
    height: 40,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: Palette.primary,
    justifyContent: 'center',
  },
  emptyButtonLabel: { fontFamily: Fonts.semiBold, fontSize: 14, color: Palette.textOnPrimary },
  card: {
    marginHorizontal: 20,
    backgroundColor: Palette.surface,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 12,
  },
  pressed: { opacity: 0.7 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  placeText: { fontFamily: Fonts.regular, fontSize: 14, color: SECONDARY, flexShrink: 1 },
  chip: {
    backgroundColor: Palette.brandSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Palette.textBrand },
  chipMuted: { backgroundColor: Palette.subtle },
  chipTextMuted: { color: SECONDARY },
  body: { fontFamily: Fonts.regular, fontSize: 16, lineHeight: 24, color: Palette.text },
  meta: { fontFamily: Fonts.regular, fontSize: 13, color: SECONDARY },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
    // iOS 탭 바가 화면 위에 떠 있으므로 그 위에 둡니다 (지도 탭과 같은 높이).
    bottom: 100,
  },
  regionCard: {
    backgroundColor: Palette.surface,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 12,
  },
  district: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  districtDivider: { borderBottomWidth: 1, borderBottomColor: DIVIDER },
  districtName: { fontFamily: Fonts.regular, fontSize: 16, lineHeight: 24, color: Palette.text },
  hint: { fontFamily: Fonts.regular, fontSize: 13, color: SECONDARY },
});
