import { useRouter } from 'expo-router';
import { Bell, Navigation, Pencil } from 'lucide-react-native';
import { cellOf, parseGridId } from '@echo/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EchoMap, type EchoMapHandle } from '@/components/echo-map';
import { GlassSurface } from '@/components/glass-surface';
import { MapToast } from '@/components/map-toast';
import { QuestionCard } from '@/components/question-card';
import { ServerStatus } from '@/components/server-status';
import { SubmissionBanner } from '@/components/submission-banner';
import logo from '@/assets/images/logo.png';
import { Fonts, Palette, Spacing } from '@/constants/theme';
import { useCurrentLocation } from '@/hooks/use-current-location';
import { useNearbyMemos } from '@/hooks/use-nearby-memos';
import { useSession } from '@/hooks/use-session';
import { useSubmission } from '@/hooks/use-submission';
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

type Notice = { icon: 'pin'; title: string; description?: string };

/** 첫 메모 공개 후 알림 요청 시트를 이번 실행에서 이미 보였는지 (세션을 기기에 저장하지 않아 실행마다 한 번) */
let notificationAsked = false;

export default function MapScreen() {
  const map = useRef<EchoMapHandle>(null);
  const router = useRouter();
  const session = useSession();
  const { status, location, retry } = useCurrentLocation();
  const { cells, questions, loaded } = useNearbyMemos(location, session);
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
  const [notice, setNotice] = useState<Notice | null>(null);

  // 작성 시트를 닫고 기다리던 메모가 보류·차단되면 결과 시트를 띄웁니다 (푸시 알림을 붙이기 전까지).
  // 첫 메모가 공개되면 알림 요청 시트를 띄웁니다 (피그마 「첫 메모 게시 후 - 알림 요청」).
  const shownResult = useRef<unknown>(null);
  useEffect(() => {
    if (!submission || shownResult.current === submission) return;
    if (
      submission.background &&
      (submission.status === 'held' || submission.status === 'blocked')
    ) {
      shownResult.current = submission;
      router.push('/submission-result');
    } else if (submission.status === 'published' && !notificationAsked) {
      shownResult.current = submission;
      notificationAsked = true;
      router.push('/notification-ask');
    }
  }, [submission, router]);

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
    else
      setNotice({
        icon: 'pin',
        title: '가까이 가면 볼 수 있어요',
        description: '이 칸 근처로 가면 메모를 열 수 있어요.',
      });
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
          <GlassSurface style={styles.logoPill}>
            <Image
              source={logo}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="echo."
            />
          </GlassSurface>
          {/* 알림 세부 화면은 아직 없어 아이콘만 둡니다. 화면이 생기면 Pressable로 감싸 연결합니다. */}
          <GlassSurface style={styles.circle}>
            <Bell size={20} color={Palette.text} strokeWidth={2} accessibilityLabel="알림" />
          </GlassSurface>
        </View>
        <View style={styles.cards} pointerEvents="box-none">
          {status === 'denied' && (
            <MapToast
              icon="pin"
              title="주변 메모를 보려면 위치가 필요해요"
              description="설정에서 위치를 '앱을 사용하는 동안'으로 바꿔 주세요. 정확한 위치는 저장하지 않아요."
              wideAction={{ label: '설정 열기', onPress: () => void Linking.openSettings() }}
            />
          )}
          {status === 'unavailable' && (
            <MapToast
              icon="pin"
              title="위치를 확인할 수 없어요"
              description="기기의 위치 서비스가 켜져 있는지 확인해 주세요."
              wideAction={{ label: '다시 확인', onPress: retry }}
            />
          )}
          <SubmissionBanner />
          {notice && (
            <MapToast icon={notice.icon} title={notice.title} description={notice.description} />
          )}
          {status === 'granted' &&
            loaded &&
            cells.length === 0 &&
            // 물음표 핀은 멀리 있는 것도 내려오므로, 지금 띄운 질문 카드가 없을 때만 봅니다.
            !shownQuestion &&
            !submission &&
            !notice && (
              <MapToast
                icon="message"
                title="근처에 남은 메아리가 없어요"
                description="이 장소의 첫 메모를 남겨 보세요."
              />
            )}
          {/* 안내 카드가 있으면 그 아래, 없으면 로고 바로 아래에 이 장소의 질문 */}
          {shownQuestion && (
            <View pointerEvents="box-none">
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
        </View>
        {/* 개발 중 서버 상태 표시는 안내 카드 아래에 둡니다 (안내 위치에 영향 없게) */}
        {__DEV__ && <ServerStatus />}
      </SafeAreaView>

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
    // 피그마: 로고 왼쪽 22, 알림 오른쪽 26, 상태 표시줄 아래 4
    paddingHorizontal: 24,
    paddingTop: 4,
    paddingBottom: Spacing.three,
    pointerEvents: 'box-none',
  },
  // 상단 줄(echo. 로고) 아래 20 (overlay gap 8 + 12)
  cards: { marginTop: 12, gap: Spacing.two },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  // 상단 로고·알림은 Liquid Glass (components/glass-surface.tsx).
  // 로고 이미지(60) 양옆에 같은 여백 18을 두어 알약 크기를 정합니다 (피그마 「로고」 96×44).
  logoPill: {
    paddingHorizontal: 18,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // assets/images/logo.png 비율(887×282). 2026-11-16 요청으로 줄임 (79 → 60, 피그마 「echo. 로고」 60×19)
  logo: { width: 60, height: 19 },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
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
    right: 30,
    // iOS 탭 바가 지도 위에 떠 있으므로 그 위에 둡니다.
    bottom: 100,
    // 메모 남기기 버튼(높이 52)과 같은 높이의 정원 (2026-11-16 요청)
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    backgroundColor: Palette.surface,
    ...SHADOW,
  },
});
