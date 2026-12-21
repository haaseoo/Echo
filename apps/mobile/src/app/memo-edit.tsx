import { countCharacters, MEMO_MAX_LENGTH, normalizeBody } from '@echo/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { PrimaryButton, SettingsScreen } from '@/components/settings';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
import { api, ApiRequestError } from '@/lib/api';
import { editErrorMessage } from '@/lib/memo-messages';

/** 내 메모 수정 (메모 더보기 → 수정하기). 게시 후 10분 안에만 서버가 받아 줍니다. */
export default function MemoEditScreen() {
  const router = useRouter();
  const { id, body: initial } = useLocalSearchParams<{ id: string; body?: string }>();
  const [body, setBody] = useState(initial ?? '');
  const [sending, setSending] = useState(false);
  const normalized = normalizeBody(body);
  const length = countCharacters(normalized);
  const invalid =
    length === 0 || length > MEMO_MAX_LENGTH || normalized === normalizeBody(initial ?? '');

  const save = async () => {
    if (!id) return;
    setSending(true);
    try {
      const result = await api.updateMemo(id, normalized);
      if (result.status === 'held') {
        Alert.alert(
          '수정본을 확인하고 있어요',
          '확인이 끝날 때까지 원래 메모가 그대로 보여요. 아카이브에서 확인 중인지 볼 수 있어요.',
        );
      }
      router.back();
    } catch (err) {
      Alert.alert(
        '고치지 못했어요',
        editErrorMessage(err instanceof ApiRequestError ? err : { code: '', message: '' }),
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <SettingsScreen
        handle
        title="메모 수정"
        footer={
          <PrimaryButton
            label={sending ? '고치는 중…' : '수정하기'}
            onPress={() => void save()}
            disabled={invalid || sending}
          />
        }
      >
        <View style={styles.card}>
          <TextInput
            value={body}
            onChangeText={setBody}
            multiline
            autoFocus
            maxLength={MEMO_MAX_LENGTH * 2}
            style={styles.input}
            accessibilityLabel="메모 내용"
          />
          <Text style={[styles.count, length > MEMO_MAX_LENGTH && { color: Color.fg.critical }]}>
            {length}/{MEMO_MAX_LENGTH}
          </Text>
        </View>
      </SettingsScreen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.card,
    padding: Space.x5,
    gap: Space.x2,
  },
  input: {
    minHeight: 120,
    fontFamily: Fonts.regular,
    ...Typography.headline,
    lineHeight: 29,
    color: Color.fg.neutral,
    textAlignVertical: 'top',
  },
  count: {
    alignSelf: 'flex-end',
    fontFamily: Fonts.regular,
    ...Typography.label2,
    color: Color.fg.neutralMuted,
  },
});
