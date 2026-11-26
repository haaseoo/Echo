import { cellOf, type LocationInput, type Memo } from '@echo/shared';
import { useNavigation, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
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

import { Fonts, Palette } from '@/constants/theme';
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
  | { phase: 'ready'; query: Query; items: Memo[]; nextCursor: string | null };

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
  // 시트를 맨 위(전체 높이)까지 올렸을 때만 닫기 버튼을 보입니다. 절반일 때는 아래로 내려 닫습니다.
  const [expanded, setExpanded] = useState(false);
  useEffect(
    () =>
      // native-stack의 시트 높이 변경 이벤트. index는 sheetAllowedDetents([0.5, 1])의 위치입니다.
      (navigation as unknown as SheetEvents).addListener('sheetDetentChange', (event) =>
        setExpanded(event.data.index === 1),
      ),
    [navigation],
  );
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
      setState({ phase: 'ready', query, items: page.items, nextCursor: page.nextCursor });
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
  // 피그마 「이 칸의 메모 (v2)」: "여기 남겨진 메모 3개". 아직 다 받지 않았으면 "20개 이상"
  const count =
    state.phase === 'ready' && state.items.length > 0
      ? ` ${state.items.length}개${state.nextCursor ? ' 이상' : ''}`
      : '';

  // 화면 절반을 가리는 시트입니다 (app/_layout.tsx의 formSheet). 위로 끌어 올리면 크게, 아래로 내리면 닫힙니다.
  // 손잡이는 시스템이 그리고, 닫기 버튼은 두지 않습니다.
  //
  // 머리와 목록을 감싸는 View 없이 그대로 둡니다. react-native-screens는 시트 안의 [머리, 목록] 구조만
  // 알아보고 목록 높이를 지금 시트 높이(절반·전체)에 맞춥니다. 감싸면 목록이 시트보다 길게 잡혀,
  // 만졌을 때 메모가 머리 뒤로 올라가 가려집니다. 머리는 하나의 화면 요소로 남도록 collapsable={false}를 줍니다.
  return (
    <>
      <View style={styles.header} collapsable={false}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, styles.flex]} accessibilityRole="header">
            여기 남겨진 메모{count}
          </Text>
          {expanded && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              onPress={() => router.back()}
              style={styles.close}
            >
              <X size={22} color={Palette.text} strokeWidth={2} />
            </Pressable>
          )}
        </View>
        <Text style={styles.caption}>가까이 있을 때만 볼 수 있어요</Text>
      </View>

      {state.phase === 'loading' && (
        <View style={[styles.center, { paddingBottom: insets.bottom }]}>
          <ActivityIndicator color={Palette.green} />
          <Text style={styles.caption}>위치를 확인하고 있어요.</Text>
        </View>
      )}

      {state.phase === 'error' && (
        <View style={[styles.center, { paddingBottom: insets.bottom }]}>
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
          style={styles.flex}
          contentInsetAdjustmentBehavior="never"
          data={state.items}
          keyExtractor={(memo) => memo.id}
          contentContainerStyle={[styles.list, { paddingBottom: 32 + insets.bottom }]}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Palette.green} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <Text style={[styles.caption, styles.centerText]}>여기 남아 있는 메모가 없어요.</Text>
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator color={Palette.green} /> : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="메모 상세를 열어요"
              onPress={() => router.push({ pathname: '/memo', params: { id: item.id } })}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              {/* 피그마 「이 칸의 메모 (시트)」: 닉네임·날짜·남은 시간을 위에. 답장·반응 수는 보여 주지 않음 */}
              <View style={styles.meta}>
                <Text style={styles.caption} numberOfLines={1}>
                  {[item.nickname, dayLabel(item.createdDate, new Date())]
                    .concat(item.isMine ? ['내 메모'] : [])
                    .concat(item.edited ? ['수정됨'] : [])
                    .join(' · ')}
                </Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{remainingLabel(item.expiresAt, now)}</Text>
                </View>
              </View>
              {item.question && (
                <Text style={styles.questionLine} numberOfLines={1}>
                  {item.question.placeName} · {item.question.body}
                </Text>
              )}
              <Text style={styles.body}>{item.body}</Text>
            </Pressable>
          )}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // 손잡이 아래 (피그마: 손잡이 8+5, 머리 위 15·아래 14)
  header: {
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 14,
    gap: 4,
    backgroundColor: Palette.background,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: Fonts.semiBold, fontSize: 22, lineHeight: 34, color: Palette.text },
  caption: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: Palette.textSecondary,
  },
  body: { fontFamily: Fonts.regular, fontSize: 17, lineHeight: 27, color: Palette.text },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  centerText: { textAlign: 'center' },
  retry: {
    backgroundColor: Palette.primary,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryLabel: { fontFamily: Fonts.semiBold, fontSize: 15, color: Palette.textOnPrimary },
  list: { paddingHorizontal: 16, gap: 10 },
  card: { backgroundColor: Palette.surface, borderRadius: 24, padding: 20, gap: 12 },
  questionLine: { fontFamily: Fonts.semiBold, fontSize: 13, color: Palette.textSecondary },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: {
    backgroundColor: Palette.brandSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Palette.textBrand },
  pressed: { opacity: 0.6 },
});
