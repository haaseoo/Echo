import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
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

import { Colors, Fonts, Spacing } from '@/constants/theme';
import { useCurrentLocation } from '@/hooks/use-current-location';
import { useSession } from '@/hooks/use-session';
import { useSubmission } from '@/hooks/use-submission';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiRequestError, submissions } from '@/lib/api';
import { bodyStatus, isAccuracyEnough, writeErrorMessage } from '@/lib/memo-messages';

/** 개발용 로그인에 쓰는 계정 이름. 서버의 DEV_LOGIN_ENABLED가 켜져 있어야 합니다. */
const DEV_ACCOUNT_NAME = 'tester';

/**
 * 메모 작성 (지도 위 버튼으로 여는 모달).
 *
 * 게시를 누르면 기기 위치만 새로 확인하고 바로 닫습니다. 검토와 게시는 이어서 진행되며,
 * 지도에 "게시 중" 핀과 결과 안내가 표시됩니다. 다른 사람에게는 검토를 통과한 뒤에만 보입니다.
 * 위치는 요청 본문으로만 보내고 화면에 좌표를 표시하지 않습니다. 사진 첨부는 S3 설정 후 추가합니다.
 */
export default function ComposeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();
  const submission = useSubmission();
  const { status: locationStatus, location } = useCurrentLocation();

  // 차단·실패 후 "고쳐 쓰기"로 들어오면 이전 내용을 채웁니다.
  const [initialDraft] = useState(() => submissions.draftToEdit());
  const [text, setText] = useState(initialDraft?.body ?? '');
  const [scrapAllowed, setScrapAllowed] = useState(initialDraft?.scrapAllowed ?? true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const body = bodyStatus(text);
  const sending = submission?.status === 'sending';
  const locationReady = locationStatus === 'granted' && isAccuracyEnough(location?.accuracy);
  const canSubmit =
    Boolean(session) && body.canSubmit && locationStatus === 'granted' && !checking && !sending;

  const onChangeText = (value: string) => {
    setText(value);
    setError(null);
  };

  const devLogin = async () => {
    setLoggingIn(true);
    setError(null);
    try {
      await api.devLogin(DEV_ACCOUNT_NAME);
    } catch (err) {
      const notEnabled = err instanceof ApiRequestError && err.status === 404;
      setError(
        notEnabled
          ? '서버의 개발용 로그인이 꺼져 있어요. 루트 .env의 DEV_LOGIN_ENABLED를 확인하세요.'
          : writeErrorMessage(
              err instanceof ApiRequestError ? err : { code: 'INTERNAL', message: '' },
            ),
      );
    } finally {
      setLoggingIn(false);
    }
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
        { body: text, scrapAllowed },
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

  const textStyle = { color: theme.text, fontFamily: Fonts.regular };
  const secondaryStyle = { color: theme.textSecondary, fontFamily: Fonts.regular };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
            <Text style={[styles.headerAction, secondaryStyle]}>취소</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: theme.text }]}>메모 남기기</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.place, { backgroundColor: theme.surface }]}>
            <Text style={textStyle}>지금 있는 곳</Text>
            <Text style={[styles.small, locationReady ? secondaryStyle : styles.warning]}>
              {placeLabel(locationStatus, location?.accuracy ?? null)}
            </Text>
          </View>

          {!session && (
            <View style={[styles.notice, { backgroundColor: theme.surface }]}>
              <Text style={textStyle}>메모를 남기려면 로그인이 필요해요.</Text>
              {__DEV__ ? (
                <PrimaryButton
                  label={loggingIn ? '로그인 중' : '개발용 계정으로 로그인'}
                  onPress={devLogin}
                  disabled={loggingIn}
                />
              ) : (
                <Text style={[styles.small, secondaryStyle]}>로그인 기능을 준비하고 있어요.</Text>
              )}
            </View>
          )}

          <TextInput
            value={text}
            onChangeText={onChangeText}
            placeholder="이 장소에 남기고 싶은 이야기를 적어 주세요"
            placeholderTextColor={theme.textSecondary}
            multiline
            autoFocus
            editable={!checking}
            style={[styles.input, textStyle, { borderColor: theme.surface }]}
          />
          <Text
            style={[styles.counter, body.tooLong ? styles.warning : secondaryStyle]}
            accessibilityLabel={`현재 ${body.length}자, 최대 100자`}
          >
            {body.label}
          </Text>

          <View style={styles.toggleRow}>
            <View style={styles.toggleText}>
              <Text style={textStyle}>스크랩 허용</Text>
              <Text style={[styles.small, secondaryStyle]}>
                다른 사람이 이 메모를{'\n'}자신의 스크랩북에 보관할 수 있어요.
              </Text>
            </View>
            <Switch
              value={scrapAllowed}
              onValueChange={setScrapAllowed}
              disabled={checking}
              trackColor={{ true: Colors.brand }}
              accessibilityLabel="스크랩 허용"
            />
          </View>

          {error && <Text style={[styles.small, styles.warning]}>{error}</Text>}
          {sending && (
            <Text style={[styles.small, secondaryStyle]}>
              이전 메모를 게시하고 있어요. 끝나면 새 메모를 남길 수 있어요.
            </Text>
          )}

          <Text style={[styles.small, secondaryStyle]}>
            게시하면 자동 검토를 거쳐 공개돼요.{'\n'}공개되면 24시간 동안 이 장소 근처에서 볼 수
            있어요.
          </Text>
        </ScrollView>

        <View style={styles.footer}>
          <PrimaryButton
            label={checking ? '위치 확인 중' : '게시하기'}
            onPress={submit}
            disabled={!canSubmit}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function placeLabel(status: string, accuracy: number | null) {
  if (status === 'denied') return '위치 권한이 필요해요. 설정에서 위치 접근을 허용해 주세요.';
  if (status === 'unavailable') return '위치를 확인할 수 없어요. 위치 서비스를 확인해 주세요.';
  if (accuracy === null) return '위치를 확인하고 있어요.';
  if (!isAccuracyEnough(accuracy)) {
    return `위치가 정확하지 않아요 (오차 약 ${Math.round(accuracy)}m). 잠시 기다려 주세요.`;
  }
  return '지도에는 정확한 위치 대신 100m 범위의 중심에 표시돼요.';
}

function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, disabled && styles.buttonDisabled]}
    >
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.two,
  },
  headerAction: { fontSize: 16 },
  headerTitle: { fontSize: 17, fontFamily: Fonts.semiBold },
  headerSpacer: { width: 32 },
  content: { padding: Spacing.three, gap: Spacing.three },
  place: { borderRadius: 12, padding: Spacing.three, gap: Spacing.one },
  notice: { borderRadius: 12, padding: Spacing.three, gap: Spacing.two },
  input: {
    minHeight: 140,
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    fontSize: 16,
    lineHeight: 24,
    textAlignVertical: 'top',
  },
  counter: { alignSelf: 'flex-end', fontSize: 13, marginTop: -Spacing.two },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  toggleText: { flex: 1, gap: Spacing.one },
  small: { fontSize: 13, lineHeight: 19 },
  warning: { color: Colors.accent, fontFamily: Fonts.regular },
  footer: { padding: Spacing.three },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 12,
    backgroundColor: Colors.brand,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonLabel: { color: '#FFFFFF', fontSize: 16, fontFamily: Fonts.semiBold },
});
