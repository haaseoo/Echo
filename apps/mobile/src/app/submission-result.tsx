import { useRouter } from 'expo-router';
import { Ban, Bell, X } from 'lucide-react-native';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton, TextButton } from '@/components/settings';
import { SheetHandle } from '@/components/sheet-handle';
import { Fonts, Palette } from '@/constants/theme';
import { useSubmission } from '@/hooks/use-submission';
import { submissions } from '@/lib/api';
import { CATEGORY_DETAILS } from '@/lib/memo-messages';

/**
 * 게시 결과 시트 (피그마 「게시 결과 - 보류」「게시 결과 - 차단」).
 * 작성 시트에서 결과를 기다리다 보류·차단되면 이 화면으로 바뀌고,
 * 지도에서 기다리던 중에 결과가 나오면 지도가 띄웁니다.
 * 보류·차단된 메모는 다른 사람에게 공개되지 않습니다.
 */
export default function SubmissionResultScreen() {
  const router = useRouter();
  const submission = useSubmission();

  const close = () => {
    submissions.dismiss();
    router.back();
  };

  if (submission?.status !== 'held' && submission?.status !== 'blocked') {
    // 이미 닫힌 결과로 들어온 경우
    return (
      <SafeAreaView style={styles.screen}>
        <CloseButton onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const blocked = submission.status === 'blocked';
  const reasons = blocked
    ? submission.categories.map((category) => CATEGORY_DETAILS[category])
    : [];

  return (
    <SafeAreaView style={styles.screen}>
      <CloseButton onPress={close} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.icon, blocked ? styles.iconBlocked : styles.iconHeld]}>
          {blocked ? (
            <Ban size={26} color={Palette.danger} strokeWidth={2.2} />
          ) : (
            <Bell size={30} color={Palette.text} strokeWidth={1.8} />
          )}
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {blocked ? '이 메모는\n올릴 수 없어요' : '조금 더 확인이\n필요해요'}
        </Text>
        <Text style={styles.description}>
          {blocked
            ? '운영 규칙에 맞지 않는 내용이 있어 게시하지 않았어요.'
            : '운영자가 24시간 안에 직접 확인해요.\n확인 전까지는 나에게만 보여요.'}
        </Text>

        {reasons.map((reason) => (
          <View key={reason.title} style={styles.card}>
            <Text style={styles.reasonLabel}>차단 사유</Text>
            <Text style={styles.reasonTitle}>{reason.title}</Text>
            <Text style={styles.description}>{reason.detail}</Text>
          </View>
        ))}

        <View style={[styles.card, styles.preview]}>
          <Text style={styles.previewMeta}>내 메모 · 오늘</Text>
          <Text style={styles.previewBody}>{submission.draft.body}</Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {blocked ? (
          <>
            {/* 작성 화면이 차단된 내용을 채워 엽니다 (draftToEdit). */}
            <PrimaryButton label="메모 고치기" onPress={() => router.replace('/compose')} />
            <TextButton
              label="판정이 잘못됐나요? 운영자에게 메일 보내기"
              onPress={() =>
                Alert.alert('준비 중이에요', '운영자 메일 주소가 정해지면 연결할게요.')
              }
            />
          </>
        ) : (
          <PrimaryButton label="확인" onPress={close} />
        )}
      </View>
    </SafeAreaView>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.header}>
      <SheetHandle />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={onPress}
        style={styles.close}
      >
        <X size={22} color={Palette.text} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.background },
  header: { paddingHorizontal: 20, paddingTop: 12 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24, gap: 16 },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  iconHeld: { backgroundColor: Palette.divider },
  iconBlocked: { backgroundColor: Palette.dangerSoft },
  title: {
    fontFamily: Fonts.semiBold,
    fontSize: 26,
    lineHeight: 34,
    letterSpacing: -0.52,
    color: Palette.text,
  },
  description: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    lineHeight: 23,
    color: Palette.textSecondary,
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 6,
  },
  reasonLabel: { fontFamily: Fonts.semiBold, fontSize: 12, color: Palette.danger },
  reasonTitle: { fontFamily: Fonts.semiBold, fontSize: 16, lineHeight: 22, color: Palette.text },
  preview: { gap: 12, marginTop: 4 },
  previewMeta: { fontFamily: Fonts.semiBold, fontSize: 14, color: Palette.textSecondary },
  previewBody: { fontFamily: Fonts.regular, fontSize: 16, lineHeight: 24, color: Palette.text },
  footer: { paddingHorizontal: 20, paddingBottom: 8, gap: 8 },
});
