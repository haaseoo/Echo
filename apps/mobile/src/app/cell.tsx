import { cellOf, type LocationInput, type Memo } from '@echo/shared';
import { useNavigation, useRouter } from 'expo-router';

import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CLOSE_BUTTON_SIZE, CLOSE_BUTTON_TOP, CloseButton } from '@/components/close-button';
import { GlowBorder } from '@/components/glow-border';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
import { getFreshLocation } from '@/lib/fresh-location';
import { dayLabel } from '@/lib/dates';
import { api, ApiRequestError } from '@/lib/api';
import { remainingLabel } from '@/lib/grid-overlay';
import { isAccuracyEnough, readErrorMessage } from '@/lib/memo-messages';

const PAGE_SIZE = 20;

type SheetEvents = {
  addListener: (
    type: 'sheetDetentChange',
    callback: (event: { data: { index: number; stable: boolean } }) => void,
  ) => () => void;
};

type Query = { gridId: string; location: LocationInput };

type State =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | {
      phase: 'ready';
      query: Query;
      items: Memo[];
      nextCursor: string | null;
      /** 답장+반응이 가장 많은 메모. 맨 위에 올립니다 (첫 페이지에서만 받음). */
      featured: Memo | null;
    };

/**
 * 내가 있는 격자(100m 칸)의 메모 목록.
 *
 * 핀에서 격자 ID를 넘겨받지 않고, 열 때마다 위치를 새로 확인해 내가 있는 칸만 조회합니다.
 * 본문은 같은 칸 안에서만 열람할 수 있기 때문입니다. 위치와 격자 ID는 요청 본문으로만 보냅니다.
 */
export default function CellScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  // 시트를 맨 위(전체 높이)까지 올렸을 때만 닫기 버튼을 보입니다. 4/7 높이일 때는 아래로 내려 닫습니다.
  const [expanded, setExpanded] = useState(false);
  useEffect(
    () =>
      // native-stack의 시트 높이 변경 이벤트. index는 sheetAllowedDetents([4/7, 1])의 위치입니다.
      (navigation as unknown as SheetEvents).addListener('sheetDetentChange', (event) =>
        setExpanded(event.data.index === 1),
      ),
    [navigation],
  );
  // 끝까지 올리면 iOS가 시트를 흰색으로 바꿔 흰 카드와 구별되지 않으므로, 예전처럼 회색 바탕을 깝니다.
  // 시트 안에 화면 요소를 더 넣거나 화면 옵션을 바꾸면 시트 배치가 흔들리므로, 머리와 목록에 직접 칠합니다.
  const expandedBackground = expanded && styles.expandedBackground;
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    try {
      const coords = await getFreshLocation();
      if (!isAccuracyEnough(coords.accuracy)) {
        setState({
          phase: 'error',
          message: readErrorMessage({ code: 'LOCATION_ACCURACY_LOW', message: '' }),
        });
        return;
      }
      const location = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy!,
      };
      const query = { gridId: cellOf(location).gridId, location };
      const page = await api.listInCell({ ...query, limit: PAGE_SIZE });
      setState({
        phase: 'ready',
        query,
        items: page.items,
        nextCursor: page.nextCursor,
        featured: page.featured,
      });
    } catch (err) {
      setState({
        phase: 'error',
        message:
          err instanceof ApiRequestError
            ? readErrorMessage(err)
            : '위치를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.',
      });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const loadMore = async () => {
    if (state.phase !== 'ready' || !state.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await api.listInCell({
        ...state.query,
        cursor: state.nextCursor,
        limit: PAGE_SIZE,
      });
      setState({
        ...state,
        items: [...state.items, ...page.items],
        nextCursor: page.nextCursor,
      });
    } catch (err) {
      // 더 불러오기에 실패하면(장소를 벗어난 경우 등) 지금까지의 목록 대신 안내를 보여 줍니다.
      setState({
        phase: 'error',
        message:
          err instanceof ApiRequestError
            ? readErrorMessage(err)
            : readErrorMessage({ code: '', message: '' }),
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const now = new Date();
  // 반응 많은 메모를 맨 위에 두고, 최신순 목록에서는 같은 메모를 뺍니다.
  const featured = state.phase === 'ready' ? state.featured : null;
  const memos =
    state.phase === 'ready'
      ? featured
        ? [featured, ...state.items.filter((memo) => memo.id !== featured.id)]
        : state.items
      : [];
  // 피그마 「이 칸의 메모 (v2)」: "여기 남겨진 메모 3개". 아직 다 받지 않았으면 "20개 이상"
  const count =
    state.phase === 'ready' && memos.length > 0
      ? ` ${memos.length}개${state.nextCursor ? ' 이상' : ''}`
      : '';

  // 화면 4/7을 가리는 시트입니다 (app/_layout.tsx의 formSheet). 위로 끌어 올리면 크게, 아래로 내리면 닫힙니다.
  // 손잡이는 시스템이 그리고, 닫기 버튼은 두지 않습니다.
  //
  // 머리와 목록을 감싸는 View 없이 그대로 둡니다. react-native-screens는 시트 안의 [머리, 목록] 구조만
  // 알아보고 목록 높이를 지금 시트 높이(4/7·전체)에 맞춥니다. 감싸면 목록이 시트보다 길게 잡혀,
  // 만졌을 때 메모가 머리 뒤로 올라가 가려집니다. 머리는 하나의 화면 요소로 남도록 collapsable={false}를 줍니다.
  return (
    <>
      <View
        style={[styles.header, expandedBackground, expanded && styles.headerWithClose]}
        collapsable={false}
      >
        <View style={styles.titleRow}>
          <Text style={[styles.title, styles.flex]} accessibilityRole="header">
            여기 남겨진 메모{count}
          </Text>
        </View>
        <Text style={styles.caption}>가까이 있을 때만 볼 수 있어요</Text>
        {expanded && <CloseButton onPress={() => router.back()} style={styles.close} />}
      </View>

      {state.phase === 'loading' && (
        <View style={[styles.center, expandedBackground, { paddingBottom: insets.bottom }]}>
          <ActivityIndicator color={Color.fg.brandVivid} />
          <Text style={styles.caption}>위치를 확인하고 있어요.</Text>
        </View>
      )}

      {state.phase === 'error' && (
        <View style={[styles.center, expandedBackground, { paddingBottom: insets.bottom }]}>
          <Text style={[styles.body, styles.centerText]}>{state.message}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setState({ phase: 'loading' });
              void load();
            }}
            style={styles.retry}
          >
            <Text style={styles.retryLabel}>다시 시도</Text>
          </Pressable>
        </View>
      )}

      {state.phase === 'ready' && (
        <FlatList
          // 당겨서 새로고침해도 목록이 제목 영역 위로 올라오지 않게, 목록을 남은 영역 안에 가둡니다.
          style={[styles.flex, expandedBackground]}
          contentInsetAdjustmentBehavior="never"
          data={memos}
          keyExtractor={(memo) => memo.id}
          contentContainerStyle={[styles.list, { paddingBottom: Space.x8 + insets.bottom }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={Color.fg.brandVivid}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <Text style={[styles.caption, styles.centerText]}>여기 남아 있는 메모가 없어요.</Text>
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator color={Color.fg.brandVivid} /> : undefined
          }
          renderItem={({ item }) => {
            const card = (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="메모 상세를 열어요"
                onPress={() => router.push({ pathname: '/memo', params: { id: item.id } })}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                {/* 피그마 「이 칸의 메모 (시트)」: 닉네임·날짜·남은 시간을 위에. 답장·반응 수는 보여 주지 않음 */}
                <View style={styles.meta}>
                  {/* 물음표 핀 질문에 단 답이면 닉네임 앞에 노랑 ?만 붙입니다. 질문 문장은 상세에서 봅니다. */}
                  {item.question && (
                    <View
                      style={styles.questionMark}
                      accessible
                      accessibilityLabel={`${item.question.placeName} 질문에 단 답`}
                    >
                      <Text style={styles.questionMarkText}>?</Text>
                    </View>
                  )}
                  <Text style={[styles.caption, styles.flex]} numberOfLines={1}>
                    {[item.nickname, dayLabel(item.createdDate, new Date())]
                      .concat(item.isMine ? ['내 메모'] : [])
                      .concat(item.edited ? ['수정됨'] : [])
                      .join(' · ')}
                  </Text>
                  {item.id === featured?.id && (
                    <Text style={styles.hype} accessibilityLabel="반응이 가장 많은 메모">
                      hype!
                    </Text>
                  )}
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{remainingLabel(item.expiresAt, now)}</Text>
                  </View>
                </View>
                <Text style={styles.body}>{item.body}</Text>
              </Pressable>
            );
            // 반응이 가장 많은 메모는 색이 돌아가는 테두리로 강조합니다 (2026-12-04).
            return item.id === featured?.id ? <GlowBorder>{card}</GlowBorder> : card;
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  expandedBackground: { backgroundColor: Color.bg.layerBasement },
  close: { position: 'absolute', top: CLOSE_BUTTON_TOP, left: Space.x5 },
  // 닫기 버튼이 보일 때 머리 글자를 버튼 아래로 내립니다.
  headerWithClose: { paddingTop: CLOSE_BUTTON_TOP + CLOSE_BUTTON_SIZE + Space.x3 },
  // 손잡이 아래 (피그마: 손잡이 8+5, 머리 위 15·아래 14)
  header: {
    paddingHorizontal: Space.x5,
    paddingTop: Space.x7,
    paddingBottom: Space.x3_5,
    gap: Space.x1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Space.x3 },
  flex: { flex: 1 },
  title: {
    fontFamily: Fonts.semiBold,
    ...Typography.heading2,
    lineHeight: 34,
    color: Color.fg.neutral,
  },
  caption: {
    fontFamily: Fonts.regular,
    ...Typography.label2,
    lineHeight: 23,
    color: Color.fg.neutralMuted,
  },
  body: {
    fontFamily: Fonts.regular,
    ...Typography.headline,
    lineHeight: 29,
    color: Color.fg.neutral,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.x4,
    padding: Space.x6,
  },
  centerText: { textAlign: 'center' },
  retry: {
    backgroundColor: Color.bg.neutralSolid,
    borderRadius: Radius.full,
    paddingHorizontal: Space.x5,
    paddingVertical: Space.x2_5,
  },
  retryLabel: { fontFamily: Fonts.semiBold, ...Typography.body2, color: Color.fg.onSolid },
  list: { paddingHorizontal: Space.x4, gap: Space.x2_5 },
  card: {
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.card,
    padding: Space.x5,
    gap: Space.x3,
  },
  questionMark: {
    width: 22,
    height: 22,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.question,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionMarkText: {
    fontFamily: Fonts.semiBold,
    ...Typography.caption1,
    color: Color.fg.question,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.x2,
  },
  badge: {
    backgroundColor: Color.bg.brandWeak,
    borderRadius: Radius.full,
    paddingHorizontal: Space.x2_5,
    paddingVertical: Space.x1,
  },
  badgeText: { fontFamily: Fonts.semiBold, ...Typography.caption1, color: Color.fg.brand },
  // 알약 배지 없이 글자만 (2026-12-04)
  hype: { fontFamily: Fonts.semiBold, ...Typography.caption1, color: Color.fg.brand },
  pressed: { opacity: 0.6 },
});
