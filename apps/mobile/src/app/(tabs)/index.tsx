import { useIsFocused, useRouter } from 'expo-router';
import { Bell, Navigation, Pencil } from 'lucide-react-native';
import { cellOf, parseGridId } from '@echo/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EchoMap, type EchoMapHandle } from '@/components/echo-map';
import { GlassSurface } from '@/components/glass-surface';
import { MapToast } from '@/components/map-toast';
import { ServerStatus } from '@/components/server-status';
import { isSubmissionBannerShown, SubmissionBanner } from '@/components/submission-banner';
import logo from '@/assets/images/logo.png';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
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
import { questionStore } from '@/lib/question-store';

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
  const questionPins = useMemo(
    () => questions.map((question) => ({ ...question.center, accessible: question.accessible })),
    [questions],
  );
  const submission = useSubmission();
  const locationProblem = status === 'denied' || status === 'unavailable';
  const bannerShown = isSubmissionBannerShown(submission);
  const [range, setRange] = useState<CellRange | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // "근처에 남은 메아리가 없어요"를 닫거나 다른 카드로 바뀌면 이번 실행 동안 다시 띄우지 않습니다.
  const [emptyDismissed, setEmptyDismissed] = useState(false);

  // 지도 위 안내 카드는 한 번에 하나입니다. 새 카드가 열리면 앞의 카드는 가려지는 게 아니라 닫히고,
  // 카드를 닫으면 그 뒤에 있던 카드가 다시 나오지 않습니다.
  const closeCards = useCallback(() => {
    setNotice(null);
    setEmptyDismissed(true);
  }, []);
  const showNotice = (next: Notice) => {
    closeCards();
    setNotice(next);
  };
  // 물음표 핀은 지도 위 카드 대신 아래에서 올라오는 질문 시트로 엽니다. 떠 있던 안내 카드는 닫습니다.
  const openQuestion = (index: number) => {
    const question = questions[index];
    if (!question) return;
    closeCards();
    questionStore.set(question);
    router.push({ pathname: '/question', params: { id: question.id } });
  };
  // 게시 안내가 뜨면 그 전 카드는 닫습니다.
  useEffect(() => {
    if (bannerShown) closeCards();
  }, [bannerShown, closeCards]);

  // 작성 시트를 닫고 기다리던 메모가 보류·차단되면 결과 시트를 띄웁니다 (푸시 알림을 붙이기 전까지).
  // 첫 메모가 공개되면 알림 요청 시트를 띄웁니다 (피그마 「첫 메모 게시 후 - 알림 요청」).
  // 작성 시트가 아직 떠 있을 때 띄우면 시트의 닫기(back)가 새 시트를 대신 닫아, 작성 시트가 "게시하는 중"으로
  // 남습니다. 지도 화면이 다시 보일 때(시트가 닫힌 뒤) 띄웁니다.
  const focused = useIsFocused();
  const shownResult = useRef<unknown>(null);
  useEffect(() => {
    if (!focused || !submission || shownResult.current === submission) return;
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
  }, [focused, submission, router]);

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
      showNotice({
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
        onQuestionPress={openQuestion}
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
          {/* 알림 화면은 아직 없어 누르면 준비 중 안내만 띄웁니다. 화면이 생기면 여기서 연결합니다. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="알림"
            onPress={() => Alert.alert('준비 중이에요', '알림 화면은 곧 열어 둘게요.')}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <GlassSurface style={styles.circle}>
              <Bell size={20} color={Color.fg.neutral} strokeWidth={2} />
            </GlassSurface>
          </Pressable>
        </View>
        <View style={styles.cards} pointerEvents="box-none">
          {/* 카드는 한 번에 하나만. 위치 문제와 게시 안내는 늘 맨 앞이고, 나머지는 마지막에 연 카드만 남습니다. */}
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
          {!locationProblem && <SubmissionBanner />}
          {!locationProblem && !bannerShown && notice && (
            <MapToast
              icon={notice.icon}
              tone="neutral"
              title={notice.title}
              description={notice.description}
              onClose={closeCards}
            />
          )}
          {status === 'granted' &&
            loaded &&
            cells.length === 0 &&
            !submission &&
            !notice &&
            !emptyDismissed && (
              <MapToast
                icon="message"
                title="근처에 남은 메아리가 없어요"
                description="이 장소의 첫 메모를 남겨 보세요."
                onClose={closeCards}
              />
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
          <Pencil size={18} color={Color.fg.onSolid} strokeWidth={2} />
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
          <GlassSurface interactive style={styles.circle}>
            <Navigation
              size={18}
              color={Color.fg.brandVivid}
              fill={Color.bg.brandSolid}
              strokeWidth={2}
              style={styles.recenterIcon}
            />
          </GlassSurface>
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
    gap: Space.x2,
    // 피그마: 로고 왼쪽 22, 알림 오른쪽 26, 상태 표시줄 아래 4
    paddingHorizontal: Space.x6,
    paddingTop: Space.x1,
    paddingBottom: Space.x4,
    pointerEvents: 'box-none',
  },
  // 상단 줄(echo. 로고) 아래 20 (overlay gap 8 + 12)
  cards: { marginTop: Space.x3, gap: Space.x2 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  // 상단 로고·알림은 Liquid Glass (components/glass-surface.tsx).
  // 로고 이미지(60) 양옆에 같은 여백 18을 두어 알약 크기를 정합니다 (피그마 「로고」 96×44).
  logoPill: {
    paddingHorizontal: Space.x4_5,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // assets/images/logo.png 비율(887×282). 2026-11-16 요청으로 줄임 (79 → 60, 피그마 「echo. 로고」 60×19)
  logo: { width: 60, height: 19 },
  circle: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compose: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.x2,
    // iOS 탭 바가 지도 위에 떠 있으므로 내 위치 버튼과 같은 줄·같은 높이(44)로 둡니다 (2026-11-27 요청).
    bottom: 104,
    height: 44,
    paddingHorizontal: Space.x5,
    justifyContent: 'center',
    borderRadius: Radius.full,
    backgroundColor: Color.bg.neutralSolid,
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  composeLabel: { color: '#FFFFFF', fontFamily: Fonts.semiBold, ...Typography.body1 },
  // 애플 지도처럼 작은 Liquid Glass 원에 채운 화살표 (2026-11-27 요청). 알림 버튼, 메모 남기기
  // 버튼과 같은 44 높이로 한 줄에 둡니다.
  recenter: {
    position: 'absolute',
    right: 24,
    // iOS 탭 바가 지도 위에 떠 있으므로 그 위에 둡니다.
    bottom: 104,
    borderRadius: Radius.full,
  },
  // 화살표 모양이 오른쪽 위로 치우쳐 보여 살짝 내립니다.
  recenterIcon: { marginTop: Space.x0_5, marginRight: Space.x0_5 },
});
