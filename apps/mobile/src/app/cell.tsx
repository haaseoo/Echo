import { cellOf, type LocationInput, type Memo } from '@echo/shared';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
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

import { Colors, Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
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
  const theme = useTheme();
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

  const secondary = { color: theme.textSecondary };
  const now = new Date();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: theme.text }]}>이 장소의 메모</Text>
          <Text style={[styles.caption, secondary]}>
            지금 있는 100m 칸 안의 메모만 볼 수 있어요.
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
          <Text style={[styles.close, secondary]}>닫기</Text>
        </Pressable>
      </View>

      {state.phase === 'loading' && (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.brand} />
          <Text style={[styles.caption, secondary]}>위치를 확인하고 있어요.</Text>
        </View>
      )}

      {state.phase === 'error' && (
        <View style={styles.center}>
          <Text style={[styles.body, styles.centerText, { color: theme.text }]}>
            {state.message}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setState({ phase: 'loading' });
              void load();
            }}
            hitSlop={8}
          >
            <Text style={styles.action}>다시 시도</Text>
          </Pressable>
        </View>
      )}

      {state.phase === 'ready' && (
        <FlatList
          data={state.items}
          keyExtractor={(memo) => memo.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.brand} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ItemSeparatorComponent={() => (
            <View style={[styles.separator, { backgroundColor: theme.surface }]} />
          )}
          ListEmptyComponent={
            <Text style={[styles.caption, styles.centerText, secondary]}>
              이 장소에 남아 있는 메모가 없어요.
            </Text>
          }
          ListFooterComponent={loadingMore ? <ActivityIndicator color={Colors.brand} /> : undefined}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="메모 상세를 열어요"
              onPress={() => router.push({ pathname: '/memo', params: { id: item.id } })}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
            >
              <Text style={[styles.body, { color: theme.text }]}>{item.body}</Text>
              <View style={styles.meta}>
                <Text style={[styles.nickname, { color: theme.text }]}>{item.nickname}</Text>
                {item.isMine && <Text style={styles.mine}>내 메모</Text>}
              </View>
              <Text style={[styles.caption, secondary]}>
                {[item.createdDate.replaceAll('-', '.'), remainingLabel(item.expiresAt, now)]
                  .concat(item.edited ? ['수정됨'] : [])
                  .join(' · ')}
              </Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
  },
  headerText: { flex: 1, gap: Spacing.one },
  title: { fontSize: 20, fontFamily: Fonts.semiBold },
  close: { fontSize: 16, fontFamily: Fonts.regular },
  caption: { fontSize: 13, lineHeight: 19, fontFamily: Fonts.regular },
  body: { fontSize: 16, lineHeight: 24, fontFamily: Fonts.regular },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centerText: { textAlign: 'center' },
  action: { color: Colors.brand, fontSize: 15, fontFamily: Fonts.semiBold },
  list: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.four },
  item: { paddingVertical: Spacing.three, gap: Spacing.two },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // 닉네임은 본문과 같은 크기로 씁니다.
  nickname: { fontSize: 16, lineHeight: 24, fontFamily: Fonts.semiBold },
  mine: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.brand },
  pressed: { opacity: 0.6 },
  separator: { height: 1 },
});
