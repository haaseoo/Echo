import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Spacing } from '@/constants/theme';
import { useSubmission } from '@/hooks/use-submission';
import { useTheme } from '@/hooks/use-theme';
import { submissions } from '@/lib/api';
import { CATEGORY_LABELS } from '@/lib/memo-messages';

const PUBLISHED_VISIBLE_MS = 3000;

/** 지도 위에 내 메모 게시 진행과 결과를 안내합니다. */
export function SubmissionBanner() {
  const theme = useTheme();
  const router = useRouter();
  const submission = useSubmission();

  useEffect(() => {
    if (submission?.status !== 'published') return;
    const timer = setTimeout(() => submissions.dismiss(), PUBLISHED_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [submission]);

  if (!submission) return null;

  const rewrite = () => router.push('/compose');
  let message: string;
  const actions: { label: string; onPress: () => void }[] = [];

  switch (submission.status) {
    case 'sending':
      message = '메모를 게시하고 있어요.';
      break;
    case 'published':
      message = '메모를 남겼어요. 24시간 동안 이 장소에서 볼 수 있어요.';
      break;
    case 'held':
      message = '검토가 필요해 아직 공개되지 않았어요. 운영자가 확인한 뒤 공개 여부가 정해져요.';
      actions.push({ label: '닫기', onPress: submissions.dismiss });
      break;
    case 'blocked': {
      const reasons = submission.categories.map((category) => CATEGORY_LABELS[category]);
      message = `게시할 수 없는 내용이 있어요${reasons.length ? `: ${reasons.join(', ')}` : '.'}`;
      actions.push({ label: '고쳐 쓰기', onPress: rewrite });
      actions.push({ label: '닫기', onPress: submissions.dismiss });
      break;
    }
    case 'failed':
      message = submission.message;
      actions.push(
        submission.retryable
          ? { label: '다시 시도', onPress: () => void submissions.retry() }
          : { label: '고쳐 쓰기', onPress: rewrite },
      );
      actions.push({ label: '닫기', onPress: submissions.dismiss });
      break;
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.banner, { backgroundColor: theme.background }]}
    >
      <View style={styles.row}>
        {submission.status === 'sending' && <ActivityIndicator color={Colors.brand} />}
        <Text style={[styles.message, { color: theme.text }]}>{message}</Text>
      </View>
      {actions.length > 0 && (
        <View style={styles.actions}>
          {actions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              onPress={action.onPress}
              hitSlop={8}
            >
              <Text style={styles.action}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: 12,
    padding: Spacing.three,
    gap: Spacing.two,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  message: { flex: 1, fontFamily: Fonts.regular, fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.four },
  action: { color: Colors.brand, fontFamily: Fonts.semiBold, fontSize: 14 },
});
