import { useRouter } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, TextButton } from '@/components/settings';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';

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
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          답장이 오면 알려드릴까요?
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
    paddingHorizontal: Space.x5,
    paddingTop: Space.x7,
    // iOS 시트가 아래 안전 영역을 따로 비워 두므로 여기서는 더하지 않습니다 (2026-11-27 요청: 아래 여백 없애기).
    paddingBottom: Space.x1,
    gap: Space.x5,
  },
  sample: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.x3,
    paddingLeft: Space.x2_5,
    paddingRight: Space.x4_5,
    paddingVertical: Space.x2_5,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.layerDefault,
  },
  sampleIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.brandSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleText: { flex: 1, gap: Space.x0_5 },
  sampleTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sampleTitle: { fontFamily: Fonts.semiBold, ...Typography.label1, color: Color.fg.neutral },
  sampleTime: { fontFamily: Fonts.regular, ...Typography.caption2, color: Color.fg.neutralMuted },
  sampleBody: { fontFamily: Fonts.regular, ...Typography.caption1, color: Color.fg.neutralMuted },
  // 링크 확인 시트와 같이 가운데 정렬, 제목 한 줄 (2026-12-04)
  text: { gap: Space.x3, alignItems: 'center' },
  title: {
    fontFamily: Fonts.semiBold,
    ...Typography.heading1,
    lineHeight: 32,
    letterSpacing: -0.48,
    color: Color.fg.neutral,
    textAlign: 'center',
  },
  description: {
    fontFamily: Fonts.regular,
    ...Typography.body2,
    lineHeight: 25,
    color: Color.fg.neutralMuted,
    textAlign: 'center',
  },
  // 시트 크기는 그대로 두고 버튼만 바닥 쪽으로 내립니다 (2026-11-27 요청).
  // 위로 띄운 만큼 아래 여백을 줄여(음수 margin) fitToContents가 재는 높이는 같습니다.
  actions: { gap: Space.x2, alignItems: 'stretch', marginTop: Space.x4, marginBottom: -16 },
});
