import { useRouter } from 'expo-router';
import { Ban, Bell } from 'lucide-react-native';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CloseButton } from '@/components/close-button';
import { PrimaryButton, TextButton } from '@/components/settings';
import { SheetHandle } from '@/components/sheet-handle';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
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
        <SheetHeader onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const blocked = submission.status === 'blocked';
  const reasons = blocked
    ? submission.categories.map((category) => CATEGORY_DETAILS[category])
    : [];

  return (
    <SafeAreaView style={styles.screen}>
      <SheetHeader onPress={close} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.icon, blocked ? styles.iconBlocked : styles.iconHeld]}>
          {blocked ? (
            <Ban size={26} color={Color.fg.critical} strokeWidth={2.2} />
          ) : (
            <Bell size={30} color={Color.fg.neutral} strokeWidth={1.8} />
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

function SheetHeader({ onPress }: { onPress: () => void }) {
  return (
    <>
      <SheetHandle />
      <View style={styles.header}>
        <CloseButton onPress={onPress} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Color.bg.layerBasement },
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
    gap: Space.x4,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconHeld: { backgroundColor: Color.stroke.neutral },
  iconBlocked: { backgroundColor: Color.bg.criticalWeak },
  title: {
    fontFamily: Fonts.semiBold,
    ...Typography.title,
    lineHeight: 34,
    letterSpacing: -0.52,
    color: Color.fg.neutral,
  },
  description: {
    fontFamily: Fonts.regular,
    ...Typography.body2,
    lineHeight: 25,
    color: Color.fg.neutralMuted,
  },
  card: {
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.card,
    paddingHorizontal: Space.x5,
    paddingVertical: Space.x4_5,
    gap: Space.x1_5,
  },
  reasonLabel: { fontFamily: Fonts.semiBold, ...Typography.caption1, color: Color.fg.critical },
  reasonTitle: {
    fontFamily: Fonts.semiBold,
    ...Typography.body1,
    lineHeight: 23,
    color: Color.fg.neutral,
  },
  preview: { gap: Space.x3, marginTop: Space.x1 },
  previewMeta: { fontFamily: Fonts.semiBold, ...Typography.label1, color: Color.fg.neutralMuted },
  previewBody: {
    fontFamily: Fonts.regular,
    ...Typography.body1,
    lineHeight: 26,
    color: Color.fg.neutral,
  },
  footer: { paddingHorizontal: Space.x5, paddingBottom: Space.x2, gap: Space.x2 },
});
