import { cellOf, type LocationInput, type Memo } from '@echo/shared';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fonts, Palette } from '@/constants/theme';
import { api, ApiRequestError } from '@/lib/api';
import { remainingLabel } from '@/lib/grid-overlay';
import { isAccuracyEnough, readErrorMessage } from '@/lib/memo-messages';

const PAGE_SIZE = 20;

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
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    try {
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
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
  const count = state.phase === 'ready' && !state.nextCursor ? ` ${state.items.length}` : '';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={() => router.back()}
          style={styles.close}
        >
          <X size={22} color={Palette.text} strokeWidth={2} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          여기 남겨진 메모{count}
        </Text>
        <Text style={styles.caption}>가까이 있을 때만 볼 수 있어요</Text>
      </View>

      {state.phase === 'loading' && (
        <View style={styles.center}>
          <ActivityIndicator color={Palette.green} />
          <Text style={styles.caption}>위치를 확인하고 있어요.</Text>
        </View>
      )}

      {state.phase === 'error' && (
        <View style={styles.center}>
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
          data={state.items}
          keyExtractor={(memo) => memo.id}
          contentContainerStyle={styles.list}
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
                  {[item.nickname, shortDate(item.createdDate)]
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
                  ? {item.question.body}
                </Text>
              )}
              <Text style={styles.body}>{item.body}</Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

/** '2026-11-13' → '11월 13일' */
function shortDate(date: string) {
  const [, month, day] = date.split('-').map(Number);
  return `${month}월 ${day}일`;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.background },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 6 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontFamily: Fonts.semiBold, fontSize: 26, lineHeight: 34, color: Palette.text },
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
  list: { paddingHorizontal: 20, paddingBottom: 32, gap: 10 },
  card: { backgroundColor: Palette.surface, borderRadius: 24, padding: 20, gap: 12 },
  questionLine: { fontFamily: Fonts.semiBold, fontSize: 13, color: Palette.coralText },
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
