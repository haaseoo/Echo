import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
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

import { PrimaryButton } from '@/components/settings';
import { Fonts, Palette } from '@/constants/theme';
import { useCurrentLocation } from '@/hooks/use-current-location';
import { useSession } from '@/hooks/use-session';
import { useSubmission } from '@/hooks/use-submission';
import { submissions } from '@/lib/api';
import { bodyStatus, isAccuracyEnough, writeErrorMessage } from '@/lib/memo-messages';

/**
 * 메모 작성 (지도 위 버튼으로 여는 모달).
 *
 * 게시를 누르면 기기 위치만 새로 확인하고 바로 닫습니다. 검토와 게시는 이어서 진행되며,
 * 지도에 "게시 중" 핀과 결과 안내가 표시됩니다. 다른 사람에게는 검토를 통과한 뒤에만 보입니다.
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

  const body = bodyStatus(text);
  const sending = submission?.status === 'sending';
  const locationReady = locationStatus === 'granted' && isAccuracyEnough(location?.accuracy);
  const canSubmit =
    Boolean(session) && body.canSubmit && locationStatus === 'granted' && !checking && !sending;

  const onChangeText = (value: string) => {
    setText(value);
    setError(null);
  };

  const submit = async () => {
    if (!canSubmit) return;
    setChecking(true);
    setError(null);
    try {
      // 요청 시점의 위치를 새로 받습니다. 정확도가 부족하면 화면을 닫지 않고 안내합니다.
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      if (!isAccuracyEnough(coords.accuracy)) {
        setError(writeErrorMessage({ code: 'LOCATION_ACCURACY_LOW', message: '' }));
        return;
      }
      const started = submissions.submit(
        { body: text, scrapAllowed, questionId },
        { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy! },
      );
      if (!started) {
        setError('이전 메모를 게시하고 있어요. 끝난 뒤에 다시 시도해 주세요.');
        return;
      }
      router.back();
    } catch {
      setError('위치를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            onPress={() => router.back()}
            style={styles.close}
          >
            <X size={22} color={Palette.text} strokeWidth={2} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
            <View style={[styles.dot, !locationReady && { backgroundColor: Palette.error }]} />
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

          <View style={styles.card}>
            <TextInput
              value={text}
              onChangeText={onChangeText}
              placeholder="이 장소에 남기고 싶은 이야기를 적어 주세요"
              placeholderTextColor={Palette.textSecondary}
              multiline
              autoFocus
              editable={!checking}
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

          <View style={[styles.card, styles.toggleRow]}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>스크랩 허용</Text>
              <Text style={styles.small}>다른 사람이 자기 아카이브에 보관할 수 있어요</Text>
            </View>
            <Switch
              value={scrapAllowed}
              onValueChange={setScrapAllowed}
              disabled={checking}
              trackColor={{ true: Palette.green }}
              accessibilityLabel="스크랩 허용"
            />
          </View>

          {error && <Text style={[styles.small, styles.warning]}>{error}</Text>}
          {sending && (
            <Text style={styles.small}>
              이전 메모를 게시하고 있어요. 끝나면 새 메모를 남길 수 있어요.
            </Text>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Text style={styles.footnote}>
            자동 검토를 거쳐 공개되고,{'\n'}공개되면 24시간 동안 이 근처에서 볼 수 있어요.
          </Text>
          <PrimaryButton
            label={checking ? '위치 확인 중…' : '게시하기'}
            onPress={() => void submit()}
            disabled={!canSubmit}
          />
        </View>
      </KeyboardAvoidingView>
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
  container: { flex: 1, backgroundColor: Palette.background },
  flex: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 12 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24, gap: 14 },
  title: { fontFamily: Fonts.semiBold, fontSize: 26, lineHeight: 34, color: Palette.text },
  questionLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  questionMark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Palette.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionMarkText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Palette.textOnPrimary },
  questionLabelText: { fontFamily: Fonts.semiBold, fontSize: 13, color: Palette.coralText },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Palette.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Palette.green },
  chipText: { fontFamily: Fonts.regular, fontSize: 13, color: Palette.textSecondary },
  card: { backgroundColor: Palette.surface, borderRadius: 24, padding: 20, gap: 10 },
  body: { fontFamily: Fonts.regular, fontSize: 15, color: Palette.text },
  input: {
    minHeight: 150,
    fontFamily: Fonts.regular,
    fontSize: 17,
    lineHeight: 27,
    color: Palette.text,
    textAlignVertical: 'top',
    padding: 0,
  },
  counter: {
    alignSelf: 'flex-end',
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Palette.textSecondary,
  },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  toggleText: { flex: 1, gap: 2 },
  toggleTitle: { fontFamily: Fonts.semiBold, fontSize: 15, color: Palette.text },
  small: { fontFamily: Fonts.regular, fontSize: 13, lineHeight: 20, color: Palette.textSecondary },
  warning: { color: Palette.error },
  smallButton: {
    alignSelf: 'flex-start',
    backgroundColor: Palette.primary,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  smallButtonLabel: { fontFamily: Fonts.semiBold, fontSize: 14, color: Palette.textOnPrimary },
  footer: { paddingHorizontal: 20, paddingBottom: 8, gap: 14 },
  footnote: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: Palette.textSecondary,
    textAlign: 'center',
  },
});
