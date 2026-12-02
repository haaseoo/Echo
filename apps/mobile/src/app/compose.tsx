import { useLocalSearchParams, useRouter } from 'expo-router';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CloseButton } from '@/components/close-button';
import { PrimaryButton } from '@/components/settings';
import { SheetHandle } from '@/components/sheet-handle';
import { SheetKeyboardAvoider } from '@/components/sheet-keyboard-avoider';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
import { useCurrentLocation } from '@/hooks/use-current-location';
import { useSession } from '@/hooks/use-session';
import { useSubmission } from '@/hooks/use-submission';
import { getFreshLocation } from '@/lib/fresh-location';
import { submissions } from '@/lib/api';
import { bodyStatus, isAccuracyEnough, writeErrorMessage } from '@/lib/memo-messages';

/** 게시 결과를 시트에서 기다리는 최대 시간. 넘으면 시트를 닫고 지도에서 안내합니다 (피그마 「게시 흐름 (v2)」). */
const POSTING_WAIT_MS = 5000;

/**
 * 메모 작성 (지도 위 버튼으로 여는 모달).
 *
 * 게시를 누르면 기기 위치를 새로 확인하고 "게시하는 중"으로 결과를 기다립니다 (다시 누를 수 없음).
 * - 공개: 시트를 닫고 지도에서 토스트로 알립니다.
 * - 보류·차단: 결과 시트(submission-result)로 바꿉니다.
 * - 5초가 넘거나 시트를 닫으면: 지도에서 이어서 기다리고 결과를 안내합니다.
 * 다른 사람에게는 검토를 통과한 뒤에만 보입니다.
 * 위치는 요청 본문으로만 보내고 화면에 좌표를 표시하지 않습니다. 사진 첨부는 S3 설정 후 추가합니다.
 */
export default function ComposeScreen() {
  const router = useRouter();
  // 물음표 핀 질문에 답할 때 (지도의 질문 카드 → 답하기)
  const params = useLocalSearchParams<{ questionId?: string; place?: string; question?: string }>();
  const session = useSession();
  const submission = useSubmission();
  const { status: locationStatus, location } = useCurrentLocation();

  // 차단·실패 후 "고쳐 쓰기"로 들어오면 이전 내용을 채웁니다.
  const [initialDraft] = useState(() => submissions.draftToEdit());
  const [text, setText] = useState(initialDraft?.body ?? '');
  const [scrapAllowed, setScrapAllowed] = useState(initialDraft?.scrapAllowed ?? true);
  const questionId = params.questionId ?? initialDraft?.questionId;
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 이 시트에서 게시를 시작했는지. 결과가 나오면 시트를 닫거나 결과 시트로 바꿉니다.
  const [posting, setPosting] = useState(false);
  const postingRef = useRef(false);
  postingRef.current = posting;
  // 이 시트에서 결과(공개·보류·차단)를 받았는지. 받았으면 시트가 닫혀도 지도에서 다시 안내하지 않습니다.
  const resultShown = useRef(false);
  // 시트는 한 번만 닫습니다. 결과 상태가 다시 갱신되거나 대기 타이머와 겹쳐 두 번 닫으면 GO_BACK 오류가 납니다.
  const closed = useRef(false);
  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    if (router.canGoBack()) router.back();
  }, [router]);

  const body = bodyStatus(text);
  const sending = submission?.status === 'sending';
  const busy = checking || posting;
  const locationReady = locationStatus === 'granted' && isAccuracyEnough(location?.accuracy);
  const canSubmit =
    Boolean(session) && body.canSubmit && locationStatus === 'granted' && !busy && !sending;

  const status = submission?.status;
  useEffect(() => {
    if (!posting) return;
    if (status === 'published' || status === 'held' || status === 'blocked') {
      if (resultShown.current) return;
      resultShown.current = true;
      if (status === 'published') close();
      else {
        closed.current = true;
        router.replace('/submission-result');
      }
    } else if (status === 'failed' && submission?.status === 'failed') {
      // 시트에 남아 안내하고 다시 게시할 수 있게 합니다.
      setPosting(false);
      setError(submission.message);
    }
  }, [posting, status, submission, router, close]);

  // 오래 걸리면 시트를 닫고 지도에서 기다립니다.
  useEffect(() => {
    if (!posting) return;
    const timer = setTimeout(() => {
      if (resultShown.current) return;
      submissions.toBackground();
      close();
    }, POSTING_WAIT_MS);
    return () => clearTimeout(timer);
  }, [posting, close]);

  // 게시 중에 시트를 닫아도 결과는 지도에서 안내합니다.
  useEffect(
    () => () => {
      if (postingRef.current && !resultShown.current) submissions.toBackground();
    },
    [],
  );

  // 키보드가 올라와 있으면 아래 안내 문구를 숨겨 입력칸이 보일 자리를 남깁니다.
  const [keyboardShown, setKeyboardShown] = useState(false);
  useEffect(() => {
    // Android에는 Will 이벤트가 없어 Did 이벤트를 씁니다.
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setKeyboardShown(true),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setKeyboardShown(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const onChangeText = (value: string) => {
    setText(value);
    setError(null);
  };

  const submit = async () => {
    if (!canSubmit) return;
    setChecking(true);
    setError(null);
    try {
      // 요청 시점의 위치(최근 15초 안이면 그대로)를 씁니다. 정확도가 부족하면 화면을 닫지 않고 안내합니다.
      const coords = await getFreshLocation();
      if (!isAccuracyEnough(coords.accuracy)) {
        setError(writeErrorMessage({ code: 'LOCATION_ACCURACY_LOW', message: '' }));
        return;
      }
      // 연결 오류로 실패한 같은 내용은 같은 요청으로 다시 보내 중복 게시를 막습니다.
      const retried =
        submission?.status === 'failed' &&
        submission.retryable &&
        submission.draft.body === text &&
        submission.draft.scrapAllowed === scrapAllowed &&
        submissions.retry();
      const started =
        retried ||
        submissions.submit(
          { body: text, scrapAllowed, questionId },
          { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy! },
        );
      if (!started) {
        setError('이전 메모를 게시하고 있어요. 끝난 뒤에 다시 시도해 주세요.');
        return;
      }
      setPosting(true);
    } catch {
      setError('위치를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <SheetHandle />
      <SheetKeyboardAvoider>
        <View style={styles.header}>
          <CloseButton onPress={close} />
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          // 게시하는 중에는 내용을 고칠 수 없습니다.
          pointerEvents={posting ? 'none' : 'auto'}
        >
          {questionId && params.question ? (
            <>
              <View style={styles.questionLabel}>
                <View style={styles.questionMark}>
                  <Text style={styles.questionMarkText}>?</Text>
                </View>
                <Text style={styles.questionLabelText}>
                  {params.place ? `${params.place} · ` : ''}이 장소의 질문
                </Text>
              </View>
              <Text style={styles.title} accessibilityRole="header">
                {params.question}
              </Text>
            </>
          ) : (
            <Text style={styles.title} accessibilityRole="header">
              이 장소에{'\n'}어떤 이야기를 남길까요?
            </Text>
          )}
          <View style={styles.chip}>
            {/* 피그마 「메모 작성 - 질문에 답하기 (시트)」: 질문에 답할 때는 물음표 핀 노랑 점 */}
            <View
              style={[
                styles.dot,
                questionId && { backgroundColor: Color.bg.question },
                !locationReady && { backgroundColor: Color.bg.criticalSolid },
              ]}
            />
            <Text style={styles.chipText}>
              {locationReady && questionId
                ? '답한 메모는 질문과 함께 이 근처에 보여요'
                : placeLabel(locationStatus, location?.accuracy ?? null)}
            </Text>
          </View>

          {!session && (
            <View style={styles.card}>
              <Text style={styles.body}>메모를 남기려면 로그인이 필요해요.</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/onboarding')}
                style={styles.smallButton}
              >
                <Text style={styles.smallButtonLabel}>로그인하기</Text>
              </Pressable>
            </View>
          )}

          <View style={[styles.card, posting && styles.dimmed]}>
            <TextInput
              value={text}
              onChangeText={onChangeText}
              placeholder="이 장소에 남기고 싶은 이야기를 적어 주세요"
              placeholderTextColor={Color.fg.neutralMuted}
              multiline
              autoFocus
              editable={!busy}
              style={styles.input}
              accessibilityLabel="메모 내용"
            />
            <Text
              style={[styles.counter, body.tooLong && styles.warning]}
              accessibilityLabel={`현재 ${body.length}자, 최대 100자`}
            >
              {body.length} / 100
            </Text>
          </View>

          <View style={[styles.card, styles.toggleRow, posting && styles.dimmed]}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>스크랩 허용</Text>
              <Text style={styles.small}>다른 사람이 자기 아카이브에 보관할 수 있어요</Text>
            </View>
            <Switch
              value={scrapAllowed}
              onValueChange={setScrapAllowed}
              disabled={busy}
              trackColor={{ true: Color.bg.brandSolid }}
              accessibilityLabel="스크랩 허용"
            />
          </View>

          {error && <Text style={[styles.small, styles.warning]}>{error}</Text>}
          {sending && !posting && (
            <Text style={styles.small}>
              이전 메모를 게시하고 있어요. 끝나면 새 메모를 남길 수 있어요.
            </Text>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {!keyboardShown && (
            <Text style={styles.footnote}>
              자동 검토를 거쳐 공개되고,{'\n'}공개되면 24시간 동안 이 근처에서 볼 수 있어요.
            </Text>
          )}
          {posting ? (
            <View
              style={styles.posting}
              accessibilityRole="button"
              accessibilityState={{ disabled: true, busy: true }}
              accessibilityLabel="게시하는 중"
            >
              <ActivityIndicator size="small" color={Color.fg.onSolid} />
              <Text style={styles.postingLabel}>게시하는 중</Text>
            </View>
          ) : (
            <PrimaryButton
              label={checking ? '위치 확인 중…' : '게시하기'}
              onPress={() => void submit()}
              disabled={!canSubmit}
            />
          )}
        </View>
      </SheetKeyboardAvoider>
    </SafeAreaView>
  );
}

function placeLabel(status: string, accuracy: number | null) {
  if (status === 'denied') return '위치 권한이 필요해요. 설정에서 허용해 주세요.';
  if (status === 'unavailable') return '위치를 확인할 수 없어요. 위치 서비스를 확인해 주세요.';
  if (accuracy === null) return '위치를 확인하고 있어요.';
  if (!isAccuracyEnough(accuracy)) return '위치가 정확하지 않아요. 잠시 기다려 주세요.';
  return '정확한 위치 대신 근처로 표시돼요';
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Color.bg.layerBasement },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: Space.x5,
    paddingTop: Space.x3,
  },
  content: {
    paddingHorizontal: Space.x5,
    paddingTop: Space.x5,
    paddingBottom: Space.x6,
    gap: Space.x3_5,
  },
  title: {
    fontFamily: Fonts.semiBold,
    ...Typography.title,
    lineHeight: 34,
    color: Color.fg.neutral,
  },
  questionLabel: { flexDirection: 'row', alignItems: 'center', gap: Space.x1_5 },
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
  questionLabelText: {
    fontFamily: Fonts.semiBold,
    ...Typography.label1,
    color: Color.fg.neutralMuted,
  },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.x1_5,
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.full,
    paddingHorizontal: Space.x3,
    paddingVertical: Space.x1_5,
  },
  dot: { width: 8, height: 8, borderRadius: Radius.full, backgroundColor: Color.bg.brandSolid },
  chipText: { fontFamily: Fonts.regular, ...Typography.label2, color: Color.fg.neutralMuted },
  card: {
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.card,
    padding: Space.x5,
    gap: Space.x2_5,
  },
  body: { fontFamily: Fonts.regular, ...Typography.body2, color: Color.fg.neutral },
  input: {
    // 키보드가 올라와도 스크랩 허용이 보이도록 줄임 (150 → 100, 2026-11-27 요청). 100자는 약 4줄이라 들어갑니다.
    minHeight: 100,
    fontFamily: Fonts.regular,
    ...Typography.body1,
    lineHeight: 26,
    color: Color.fg.neutral,
    textAlignVertical: 'top',
    padding: 0,
  },
  counter: {
    alignSelf: 'flex-end',
    fontFamily: Fonts.regular,
    ...Typography.label2,
    color: Color.fg.neutralMuted,
  },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: Space.x4 },
  toggleText: { flex: 1, gap: Space.x0_5 },
  toggleTitle: { fontFamily: Fonts.semiBold, ...Typography.body2, color: Color.fg.neutral },
  small: {
    fontFamily: Fonts.regular,
    ...Typography.label2,
    lineHeight: 23,
    color: Color.fg.neutralMuted,
  },
  warning: { color: Color.fg.critical },
  smallButton: {
    alignSelf: 'flex-start',
    backgroundColor: Color.bg.neutralSolid,
    borderRadius: Radius.full,
    paddingHorizontal: Space.x4,
    paddingVertical: Space.x2,
  },
  smallButtonLabel: { fontFamily: Fonts.semiBold, ...Typography.label1, color: Color.fg.onSolid },
  footer: { paddingHorizontal: Space.x5, paddingBottom: Space.x2, gap: Space.x3_5 },
  dimmed: { opacity: 0.6 },
  // 피그마 「메모 작성 - 게시하는 중 (v2)」: 회색 알약 + 로딩
  posting: {
    height: 56,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.neutralSolidMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.x2,
  },
  postingLabel: { fontFamily: Fonts.semiBold, ...Typography.body1, color: Color.fg.onSolid },
  footnote: {
    fontFamily: Fonts.regular,
    ...Typography.label2,
    lineHeight: 23,
    color: Color.fg.neutralMuted,
    textAlign: 'center',
  },
});
