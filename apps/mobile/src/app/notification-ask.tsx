import { useRouter } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, TextButton } from '@/components/settings';
import { Fonts, Palette } from '@/constants/theme';

/**
 * 첫 메모 게시 후 - 알림 요청 시트 (피그마 「첫 메모 게시 후 - 알림 요청 (v2)」).
 * 시작하기에서 묻던 알림 권한을, 답장을 기다릴 이유가 생긴 첫 게시 직후에 묻습니다.
 * 푸시 알림(3단계)을 붙일 때 '알림 켜기'에서 시스템 권한을 요청합니다.
 * 지금은 알림 모듈(expo-notifications)이 앱에 없어 안내만 보여 주고 닫습니다.
 */
export default function NotificationAskScreen() {
  const router = useRouter();
  const done = () => router.back();

  return (
    <View style={styles.sheet}>
      <View style={styles.sample} accessible accessibilityLabel="알림 예시: 새 답장이 달렸어요">
        <View style={styles.sampleIcon}>
          <MessageCircle size={20} color="#FFFFFF" strokeWidth={2} />
        </View>
        <View style={styles.sampleText}>
          <View style={styles.sampleTop}>
            <Text style={styles.sampleTitle}>새 답장이 달렸어요</Text>
            <Text style={styles.sampleTime}>3분 전</Text>
          </View>
          <Text style={styles.sampleBody} numberOfLines={1}>
            “슈크림은 아직 있나요?”
          </Text>
        </View>
      </View>

      <View style={styles.text}>
        <Text style={styles.title} accessibilityRole="header">
          {'답장이 오면\n알려드릴까요?'}
        </Text>
        <Text style={styles.description}>
          {'방금 남긴 메모에 답장이 달리면 바로 알려드려요.\n내 메모와 참여한 대화 소식만 보내요.'}
        </Text>
      </View>

      <View style={styles.actions}>
        <PrimaryButton label="알림 켜기" onPress={done} />
        <TextButton label="나중에 할게요" onPress={done} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: Palette.background,
    paddingHorizontal: 20,
    paddingTop: 28,
    // iOS 시트가 아래 안전 영역을 따로 비워 두므로 여기서는 더하지 않습니다 (2026-11-27 요청: 아래 여백 없애기).
    paddingBottom: 4,
    gap: 20,
  },
  sample: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 10,
    paddingRight: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: Palette.surface,
  },
  sampleIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Palette.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleText: { flex: 1, gap: 2 },
  sampleTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sampleTitle: { fontFamily: Fonts.semiBold, fontSize: 14, color: Palette.text },
  sampleTime: { fontFamily: Fonts.regular, fontSize: 11, color: Palette.textSecondary },
  sampleBody: { fontFamily: Fonts.regular, fontSize: 12, color: Palette.textSecondary },
  text: { gap: 12 },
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
  // 시트 크기는 그대로 두고 버튼만 바닥 쪽으로 내립니다 (2026-11-27 요청).
  // 위로 띄운 만큼 아래 여백을 줄여(음수 margin) fitToContents가 재는 높이는 같습니다.
  actions: { gap: 8, alignItems: 'stretch', marginTop: 16, marginBottom: -16 },
});
