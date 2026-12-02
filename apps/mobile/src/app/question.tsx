import { cellOf, PROVISIONAL, type NearbyQuestion, type QuestionAnswerPreview } from '@echo/shared';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CLOSE_BUTTON_SIZE, CLOSE_BUTTON_TOP, CloseButton } from '@/components/close-button';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
import { api } from '@/lib/api';
import { dayLabel } from '@/lib/dates';
import { getFreshLocation } from '@/lib/fresh-location';
import { isAccuracyEnough } from '@/lib/memo-messages';
import { questionStore } from '@/lib/question-store';

/** 칸 안에 있을 때 답을 모두 모으려고 받는 칸 메모 페이지 수 (50개씩) */
const MAX_PAGES = 5;
/** 처음 높이의 한계 (화면 높이 대비). 답이 없을 때 너무 낮거나, 길 때 전체화면과 같아지지 않게 합니다. */
/** 답 카드 사이 간격 */
const LIST_GAP = Space.x3;
const MIN_FIRST_DETENT = 0.3;
const MAX_FIRST_DETENT = 0.85;

type SheetEvents = {
  addListener: (
    type: 'sheetDetentChange',
    callback: (event: { data: { index: number; stable: boolean } }) => void,
  ) => () => void;
};

/**
 * 물음표 핀 시트. 칸 메모 시트(cell.tsx)와 같은 모양입니다: 답 3개와 답하기 버튼이 다 보이는 높이로 올라오고, 위로 끌어 올리면 답을 모두 봅니다.
 * 질문 칸 안에 있으면 그 칸의 메모 중 이 질문의 답을 모두 보여 주고 눌러서 상세로 갑니다.
 * 칸 밖에서는 서버가 거리와 관계없이 주는 최신 답 몇 개만 보여 줍니다.
 */
export default function QuestionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  // 칸 메모 시트처럼 맨 위(전체 높이)까지 올렸을 때만 닫기 버튼을 보입니다. 처음 높이일 때는 아래로 내려 닫습니다.
  const [expanded, setExpanded] = useState(false);
  useEffect(
    () =>
      (navigation as unknown as SheetEvents).addListener('sheetDetentChange', (event) =>
        setExpanded(event.data.index === 1),
      ),
    [navigation],
  );
  // 끝까지 올리면 iOS가 시트를 흰색으로 바꿔 흰 카드와 구별되지 않으므로, 예전처럼 회색 바탕을 깝니다.
  // 시트 안에 화면 요소를 더 넣거나 화면 옵션을 바꾸면 시트 배치가 흔들리므로, 머리와 목록에 직접 칠합니다.
  const expandedBackground = expanded && styles.expandedBackground;

  // 처음 높이는 고정 비율 대신 [머리 + 답 3개 + 답하기 버튼]이 다 보이는 만큼으로 맞춥니다.
  // 머리와 목록 내용 높이를 재서 시트 높이 단계(비율)를 바꿉니다. 끝까지 올린 동안에는 바꾸지 않습니다.
  const { height: screenHeight } = useWindowDimensions();
  const headerHeight = useRef(0);
  const listHeight = useRef(0);
  const appliedDetent = useRef(0);
  // iOS는 비율을 시트 최대 높이(화면에서 위 안전 영역을 뺀 높이) 기준으로 계산합니다.
  const maxSheetHeight = screenHeight - insets.top;
  // 답하기 버튼의 위(마지막 답과의 사이)와 아래(시트 바닥) 여백을 같게 둡니다. 아래는 홈 막대 영역보다 작을 수 없습니다.
  const buttonSpace = Math.max(Space.x6, insets.bottom);
  const fitSheet = useCallback(() => {
    if (expanded || !headerHeight.current || !listHeight.current) return;
    const fraction = Math.min(
      MAX_FIRST_DETENT,
      Math.max(MIN_FIRST_DETENT, (headerHeight.current + listHeight.current) / maxSheetHeight),
    );
    if (Math.abs(fraction - appliedDetent.current) < 0.01) return;
    appliedDetent.current = fraction;
    navigation.setOptions({ sheetAllowedDetents: [fraction, 1] });
  }, [expanded, navigation, maxSheetHeight]);
  const { id } = useLocalSearchParams<{ id?: string }>();
  // 지도에서 누른 질문은 지도가 받아 둔 내용을 씁니다. 링크로 바로 들어오면 주변 조회로 다시 찾습니다.
  const [question, setQuestion] = useState<NearbyQuestion | null>(() => questionStore.get(id));
  // 칸 안에서 받은 답 전체. 받기 전이나 칸 밖이면 서버의 미리보기를 씁니다.
  const [answers, setAnswers] = useState<QuestionAnswerPreview[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (question) return;
    void (async () => {
      try {
        const coords = await getFreshLocation();
        const found = (
          await api.nearby({
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy ?? 100,
          })
        ).questions.find((item) => item.id === id);
        if (found) setQuestion(found);
        else router.back();
      } catch {
        router.back();
      }
    })();
  }, [question, id, router]);

  const loadAll = useCallback(async () => {
    if (!question) return;
    if (!question.accessible) {
      setLoading(false);
      return;
    }
    try {
      const coords = await getFreshLocation();
      if (!isAccuracyEnough(coords.accuracy)) return;
      const location = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy!,
      };
      const gridId = cellOf(location).gridId;
      // 질문 칸을 벗어났으면 미리보기만 보여 줍니다.
      if (gridId !== question.gridId) return;
      const found: QuestionAnswerPreview[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const result = await api.listInCell({ gridId, location, cursor, limit: 50 });
        for (const memo of result.items) {
          if (memo.question?.id === question.id) {
            const { id: memoId, nickname, body, createdDate } = memo;
            found.push({ id: memoId, nickname, body, createdDate });
          }
        }
        cursor = result.nextCursor ?? undefined;
        if (!cursor) break;
      }
      setAnswers(found);
    } catch {
      // 받지 못하면 미리보기를 그대로 둡니다.
    } finally {
      setLoading(false);
    }
  }, [question]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!question) return null;

  // 처음 높이에는 미리보기 수만큼만, 끝까지 올리면 받은 답을 모두 보여 줍니다.
  const allItems = answers ?? question.answers;
  const items = expanded ? allItems : allItems.slice(0, PROVISIONAL.QUESTION_ANSWER_PREVIEW_COUNT);
  const count = answers ? answers.length : question.answerCount;
  const canOpen = question.accessible && answers !== null;

  // 머리와 목록을 감싸지 않습니다 (cell.tsx와 같은 이유: 시트가 [머리, 목록] 구조일 때 목록 높이를 시트에 맞춤).
  return (
    <>
      <View
        style={[styles.header, expandedBackground, expanded && styles.headerWithClose]}
        collapsable={false}
        onLayout={(event) => {
          headerHeight.current = event.nativeEvent.layout.height;
          fitSheet();
        }}
      >
        <View style={styles.label}>
          <View style={styles.mark}>
            <Text style={styles.markText}>?</Text>
          </View>
          <Text style={styles.caption} numberOfLines={1}>
            {question.placeName} · 이 장소의 질문
          </Text>
        </View>
        <View style={styles.titleRow}>
          <Text style={[styles.title, styles.flex]} accessibilityRole="header">
            {question.body}
          </Text>
        </View>
        <Text style={styles.caption}>
          답 {count}개{question.accessible ? '' : ' · 가까이 가면 모두 볼 수 있어요'}
        </Text>
        {expanded && <CloseButton onPress={() => router.back()} style={styles.close} />}
      </View>

      <FlatList
        style={[styles.flex, expandedBackground]}
        contentInsetAdjustmentBehavior="never"
        data={items}
        keyExtractor={(answer) => answer.id}
        onContentSizeChange={(_, height) => {
          listHeight.current = height;
          fitSheet();
        }}
        contentContainerStyle={[styles.list, { paddingBottom: buttonSpace }]}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={Color.fg.brandVivid} />
          ) : (
            <Text style={[styles.caption, styles.centerText]}>
              아직 답이 없어요. 첫 답을 남겨 보세요.
            </Text>
          )
        }
        // 답하기: 답 목록 바로 아래에 둡니다. 시트 위에 띄우면 답 카드를 가리기 때문입니다.
        // 질문 장소(칸) 밖이면 버튼을 감추지 않고 회색으로 비활성화합니다.
        ListFooterComponent={
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !question.accessible }}
            accessibilityHint={question.accessible ? undefined : '질문 장소에 가면 답할 수 있어요'}
            disabled={!question.accessible}
            onPress={() =>
              // 시트를 작성 화면으로 바꿔 띄웁니다. 게시하면 바로 지도로 돌아가 게시 안내를 봅니다.
              router.replace({
                pathname: '/compose',
                params: {
                  questionId: question.id,
                  place: question.placeName,
                  question: question.body,
                },
              })
            }
            style={({ pressed }) => [
              styles.answerButton,
              { marginTop: buttonSpace - LIST_GAP },
              !question.accessible && styles.answerButtonDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Pencil size={18} color={Color.fg.onSolid} strokeWidth={2} />
            <Text style={styles.answerLabel}>답하기</Text>
          </Pressable>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole={canOpen ? 'button' : undefined}
            accessibilityHint={canOpen ? '답 메모를 열어요' : undefined}
            disabled={!canOpen}
            onPress={() => router.push({ pathname: '/memo', params: { id: item.id } })}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <Text style={styles.caption} numberOfLines={1}>
              {item.nickname} · {dayLabel(item.createdDate, new Date())}
            </Text>
            <Text style={styles.body}>{item.body}</Text>
          </Pressable>
        )}
      />
    </>
  );
}

// 글자 크기·카드 모양은 칸 메모 시트(cell.tsx)와 같습니다.
const styles = StyleSheet.create({
  expandedBackground: { backgroundColor: Color.bg.layerBasement },
  close: { position: 'absolute', top: CLOSE_BUTTON_TOP, right: Space.x5 },
  // 닫기 버튼이 보일 때 머리 글자가 그 아래로 들어가지 않게 비워 둡니다.
  headerWithClose: { paddingRight: Space.x5 + CLOSE_BUTTON_SIZE + Space.x3 },
  header: {
    paddingHorizontal: Space.x5,
    paddingTop: Space.x7,
    paddingBottom: Space.x3_5,
    gap: Space.x1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Space.x3 },
  label: { flexDirection: 'row', alignItems: 'center', gap: Space.x1_5 },
  mark: {
    width: 22,
    height: 22,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.question,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { fontFamily: Fonts.semiBold, ...Typography.caption1, color: Color.fg.question },
  title: {
    fontFamily: Fonts.semiBold,
    ...Typography.heading2,
    lineHeight: 34,
    color: Color.fg.neutral,
  },
  caption: {
    flexShrink: 1,
    fontFamily: Fonts.regular,
    ...Typography.label2,
    lineHeight: 23,
    color: Color.fg.neutralMuted,
  },
  answerButton: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.x2,
    height: 44,
    paddingHorizontal: Space.x5,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.neutralSolid,
  },
  // 설정 화면의 비활성 주 버튼과 같은 처리 (settings.tsx primaryDisabled)
  answerButtonDisabled: { opacity: 0.3 },
  answerLabel: { color: Color.fg.onSolid, fontFamily: Fonts.semiBold, ...Typography.body1 },
  flex: { flex: 1 },
  list: { paddingHorizontal: Space.x5, gap: LIST_GAP },
  centerText: { textAlign: 'center', paddingTop: Space.x5 },
  card: {
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.card,
    padding: Space.x5,
    gap: Space.x3,
  },
  body: {
    fontFamily: Fonts.regular,
    ...Typography.headline,
    lineHeight: 29,
    color: Color.fg.neutral,
  },
  pressed: { opacity: 0.6 },
});
