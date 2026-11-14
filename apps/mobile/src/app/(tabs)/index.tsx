import { useRouter } from 'expo-router';
import { Bell, Navigation, Pencil } from 'lucide-react-native';
import { cellOf, parseGridId } from '@echo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EchoMap, type EchoMapHandle } from '@/components/echo-map';
import { QuestionCard } from '@/components/question-card';
import { ServerStatus } from '@/components/server-status';
import { SubmissionBanner } from '@/components/submission-banner';
import logo from '@/assets/images/logo.png';
import { Colors, Fonts, Palette, Spacing } from '@/constants/theme';
import { useCurrentLocation } from '@/hooks/use-current-location';
import { useNearbyMemos } from '@/hooks/use-nearby-memos';
import { useSession } from '@/hooks/use-session';
import { useSubmission } from '@/hooks/use-submission';
import { useTheme } from '@/hooks/use-theme';
import {
  cellCorners,
  cellRangeOf,
  gridLines,
  sameRange,
  type CellRange,
  type GridOverlay,
  type MapBounds,
} from '@/lib/grid-overlay';
import type { MemoPin } from '@/lib/map-bridge';

const NOTICE_DURATION_MS = 2500;

export default function MapScreen() {
  const theme = useTheme();
  const map = useRef<EchoMapHandle>(null);
  const router = useRouter();
  const session = useSession();
  const { status, location, retry } = useCurrentLocation();
  const { cells, questions } = useNearbyMemos(location, session);
  // 물음표 핀: 누른 질문, 또는 내가 있는 칸의 질문을 카드로 보여 줍니다. 닫으면 그 질문은 다시 띄우지 않습니다.
  const [pickedQuestion, setPickedQuestion] = useState<string | null>(null);
  const [dismissedQuestion, setDismissedQuestion] = useState<string | null>(null);
  const questionPins = useMemo(
    () => questions.map((question) => ({ ...question.center, accessible: question.accessible })),
    [questions],
  );
  const shownQuestion =
    questions.find((question) => question.id === pickedQuestion) ??
    questions.find((question) => question.accessible && question.id !== dismissedQuestion) ??
    null;
  const submission = useSubmission();
  const [range, setRange] = useState<CellRange | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 격자는 화면에 보이는 범위만큼 기기 안에서 계산합니다 (서버 요청 없음).
  // 지도를 움직여 보이는 칸 범위가 바뀔 때와 내가 있는 칸이 바뀔 때만 다시 계산합니다.
  const onViewportChange = (bounds: MapBounds) => {
    const next = cellRangeOf(bounds);
    setRange((previous) => (sameRange(previous, next) ? previous : next));
  };
  const myCell = location ? cellOf(location) : null;
  const myColumn = myCell?.column;
  const myRow = myCell?.row;
  const grid = useMemo<GridOverlay | null>(() => {
    const cell =
      myColumn === undefined || myRow === undefined
        ? []
        : cellCorners({ column: myColumn, row: myRow });
    if (!range && cell.length === 0) return null;
    return { lines: range ? gridLines(range) : [], cell };
  }, [range, myColumn, myRow]);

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
      <EchoMap
        ref={map}
        location={location}
        pins={pins}
        grid={grid}
        onPinPress={onPinPress}
        onViewportChange={onViewportChange}
        questions={questionPins}
        onQuestionPress={(index) => setPickedQuestion(questions[index]?.id ?? null)}
      />

      <SafeAreaView edges={['top']} style={styles.overlay}>
        <View style={styles.topBar}>
          <View style={styles.logoPill}>
            <Image
              source={logo}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="echo."
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="알림"
            onPress={() => setNotice('알림은 준비 중이에요.')}
            style={styles.circle}
          >
            <Bell size={22} color={Palette.text} strokeWidth={2} />
          </Pressable>
        </View>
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

      {shownQuestion && (
        <View style={styles.question} pointerEvents="box-none">
          <QuestionCard
            question={shownQuestion}
            onAnswer={() =>
              router.push({
                pathname: '/compose',
                params: {
                  questionId: shownQuestion.id,
                  place: shownQuestion.placeName,
                  question: shownQuestion.body,
                },
              })
            }
            onClose={() => {
              setPickedQuestion(null);
              setDismissedQuestion(shownQuestion.id);
            }}
          />
        </View>
      )}

      {status === 'granted' && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/compose')}
          style={styles.compose}
        >
          <Pencil size={18} color={Palette.textOnPrimary} strokeWidth={2} />
          <Text style={styles.composeLabel}>메모 남기기</Text>
        </Pressable>
      )}

      {location && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="내 위치로 이동"
          onPress={() => map.current?.recenter()}
          style={styles.recenter}
        >
          <Navigation size={22} color={Palette.text} strokeWidth={2} />
        </Pressable>
      )}
    </View>
  );
}

/** 지도 위에 뜨는 버튼의 그림자 (디자인 규칙: 지도 위에 뜨는 것에만 그림자) */
const SHADOW = {
  elevation: 4,
  shadowColor: '#000000',
  shadowOpacity: 0.12,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
} as const;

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
  question: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    // 메모 남기기 버튼(bottom 100, 높이 52) 위에 둡니다.
    bottom: 166,
  },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logoPill: {
    height: 48,
    paddingHorizontal: 20,
    borderRadius: 24,
    backgroundColor: Palette.surface,
    justifyContent: 'center',
    ...SHADOW,
  },
  // assets/images/logo.png 비율(887×282)
  logo: { width: 79, height: 25 },
  circle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW,
  },
  compose: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    // iOS 탭 바가 지도 위에 떠 있으므로 내 위치 버튼과 같은 높이에 둡니다.
    bottom: 100,
    height: 52,
    paddingHorizontal: Spacing.four,
    justifyContent: 'center',
    borderRadius: 26,
    backgroundColor: Palette.primary,
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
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
    backgroundColor: Palette.surface,
    ...SHADOW,
  },
});
