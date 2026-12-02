import { TTL_BASE_HOURS, TTL_EXTEND_HOURS, TTL_MAX_HOURS } from '@echo/shared';
import { useRouter } from 'expo-router';
import { Clock, MapPin, MessageCircle, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/settings';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';

// 시선이 흩어지지 않게 알약마다 아이콘 하나와 한 줄만 둡니다 (2026-12-02 요청: 글이 많고 시선이 분산됨).
const POINTS: { icon: LucideIcon; label: string; inset: ViewStyle }[] = [
  { icon: MapPin, label: '현재 위치 근처에 남겨요', inset: { marginHorizontal: Space.x8 } },
  {
    icon: Clock,
    label: `${TTL_BASE_HOURS}시간 뒤 사라져요`,
    inset: { marginHorizontal: Space.x4 },
  },
  {
    icon: MessageCircle,
    // 늘어나는 시간의 상한은 처음 공개된 때부터 셉니다 (docs/decisions/mvp-policies.md).
    label: `답장마다 ${TTL_EXTEND_HOURS}시간 더, 최대 ${TTL_MAX_HOURS}시간`,
    inset: { marginHorizontal: Space.x6 },
  },
];

/**
 * 시작하기 - 서비스 소개. 로그인 다음, 위치 권한 안내 전에 보여 줍니다.
 * 메모를 남기고 답장으로 이어 가는 서비스라는 것과 공개 시간 규칙을 먼저 알려 줍니다.
 * 큰 제목과 그 아래 엇갈린 한 줄 알약 세 장을 화면 가운데에, 맨 아래 버튼만 둡니다 (제목을 먼저 읽고 알약으로 풀어 보도록).
 */
export default function IntroScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.screen}>
      {/* 제목과 알약을 한 덩어리로 화면 가운데에 둡니다 (제목만 맨 위에 두면 너무 높다는 의견). */}
      <View style={styles.center}>
        <View style={styles.text}>
          <Text style={styles.title} accessibilityRole="header">
            {'메모를 남기고, 답하며\n함께 이어가요'}
          </Text>
        </View>

        <View style={styles.points}>
          {POINTS.map(({ icon: Icon, label, inset }) => (
            <View key={label} style={[styles.pill, inset]} accessible accessibilityLabel={label}>
              <View style={styles.icon}>
                <Icon size={18} color={Color.fg.onSolid} strokeWidth={2} />
              </View>
              <Text style={styles.pillLabel} numberOfLines={1}>
                {label}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        <PrimaryButton label="다음" onPress={() => router.replace('/onboarding/location')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Color.bg.layerBasement, paddingHorizontal: Space.x5 },
  center: { flex: 1, justifyContent: 'center', gap: 40 },
  points: { gap: Space.x3 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.x3,
    paddingLeft: Space.x2,
    paddingRight: Space.x5,
    paddingVertical: Space.x2,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.layerDefault,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.brandSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillLabel: { flex: 1, fontFamily: Fonts.semiBold, ...Typography.label1, color: Color.fg.neutral },
  text: { alignItems: 'center' },
  title: {
    fontFamily: Fonts.semiBold,
    ...Typography.display,
    lineHeight: 38,
    color: Color.fg.neutral,
    textAlign: 'center',
  },
  actions: { paddingBottom: Space.x2 },
});
