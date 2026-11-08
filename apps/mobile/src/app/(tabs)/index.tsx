import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { cellOf, parseGridId, PROVISIONAL } from '@echo/shared';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KakaoMap, type KakaoMapHandle } from '@/components/kakao-map';
import { ServerStatus } from '@/components/server-status';
import { SubmissionBanner } from '@/components/submission-banner';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { useCurrentLocation } from '@/hooks/use-current-location';
import { useNearbyMemos } from '@/hooks/use-nearby-memos';
import { useSession } from '@/hooks/use-session';
import { useSubmission } from '@/hooks/use-submission';
import { useTheme } from '@/hooks/use-theme';
import { gridOverlay, type GridOverlay } from '@/lib/grid-overlay';
import type { MemoPin } from '@/lib/kakao-map-html';

const NOTICE_DURATION_MS = 2500;

export default function MapScreen() {
  const theme = useTheme();
  const map = useRef<KakaoMapHandle>(null);
  const router = useRouter();
  const session = useSession();
  const { status, location, retry } = useCurrentLocation();
  const cells = useNearbyMemos(location, session);
  const submission = useSubmission();
  const [grid, setGrid] = useState<GridOverlay | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 내가 있는 칸이 바뀔 때만 격자를 다시 계산합니다 (기기 안에서만 계산).
  useEffect(() => {
    if (!location) {
      setGrid(null);
      return;
    }
    const gridId = cellOf(location).gridId;
    setGrid((previous) =>
      previous?.gridId === gridId
        ? previous
        : gridOverlay(location, PROVISIONAL.NEARBY_PIN_RADIUS_CELLS),
    );
  }, [location]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_DURATION_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const pins: MemoPin[] = cells.flatMap((cell) => {
    const parsed = parseGridId(cell.gridId);
    if (!parsed) return [];
    return [
      {
        ...cell.center,
        count: cell.count,
        accessible: cell.accessible,
        column: parsed.column,
        row: parsed.row,
      },
    ];
  });
  // 게시 중인 내 메모는 검토가 끝나기 전이라 나에게만 "게시 중" 핀으로 보입니다.
  if (submission?.status === 'sending') {
    const { column, row } = cellOf(submission.center);
    pins.push({ ...submission.center, count: 1, accessible: true, pending: true, column, row });
  }

  // 내가 있는 칸의 핀만 열 수 있습니다. 목록 화면은 위치를 다시 확인해 내 칸만 조회합니다.
  const onPinPress = ({ column, row }: { column: number; row: number }) => {
    const pin = pins.find((item) => item.column === column && item.row === row && !item.pending);
    if (!pin) return;
    if (pin.accessible) router.push('/cell');
    else setNotice('메모가 있는 칸 안으로 가까이 가면 열려요.');
  };

  return (
    <View style={styles.container}>
      <KakaoMap ref={map} location={location} pins={pins} grid={grid} onPinPress={onPinPress} />

      <SafeAreaView edges={['top']} style={styles.overlay}>
        {__DEV__ && <ServerStatus />}
        {(status === 'denied' || status === 'unavailable') && (
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={[styles.banner, { backgroundColor: theme.surface }]}
          >
            <Text style={[styles.bannerText, { color: theme.text }]}>
              {status === 'denied'
                ? '주변 메모를 보려면 위치 권한이 필요합니다.'
                : '위치를 확인할 수 없습니다. 위치 서비스를 확인해 주세요.'}
            </Text>
            <Text style={styles.bannerAction}>설정</Text>
          </Pressable>
        )}
        <SubmissionBanner />
        {notice && (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.notice, { backgroundColor: theme.background }]}
          >
            <Text style={[styles.noticeText, { color: theme.text }]}>{notice}</Text>
          </View>
        )}
      </SafeAreaView>

      {status === 'granted' && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/compose')}
          style={styles.compose}
        >
          <Text style={styles.composeLabel}>메모 남기기</Text>
        </Pressable>
      )}

      {location && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="내 위치로 이동"
          onPress={() => map.current?.recenter()}
          style={[styles.recenter, { backgroundColor: theme.background }]}
        >
          <SymbolView
            name={{ ios: 'location.fill', android: 'my_location' }}
            size={22}
            tintColor={Colors.brand}
          />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    gap: Spacing.two,
    padding: Spacing.three,
    pointerEvents: 'box-none',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 12,
    padding: Spacing.three,
  },
  bannerText: { flex: 1 },
  bannerAction: { color: Colors.brand, fontWeight: '600' },
  notice: {
    borderRadius: 12,
    padding: Spacing.three,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  noticeText: { fontFamily: Fonts.regular, fontSize: 14 },
  compose: {
    position: 'absolute',
    alignSelf: 'center',
    // iOS 탭 바가 지도 위에 떠 있으므로 내 위치 버튼과 같은 높이에 둡니다.
    bottom: 100,
    height: 48,
    paddingHorizontal: Spacing.four,
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: Colors.brand,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  composeLabel: { color: '#FFFFFF', fontFamily: Fonts.semiBold, fontSize: 16 },
  recenter: {
    position: 'absolute',
    right: Spacing.three,
    // iOS 탭 바가 지도 위에 떠 있으므로 그 위에 둡니다.
    bottom: 100,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
