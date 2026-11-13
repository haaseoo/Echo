import { useRouter } from 'expo-router';
import { Check, MessageCircle, PawPrint, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { PermissionIntro } from '@/components/onboarding';
import { Fonts, Palette } from '@/constants/theme';

type Sample = {
  icon: LucideIcon;
  title: string;
  time: string;
  body: string;
  iconColor: string;
  background: string;
  /** 가운데 카드만 넓게 (피그마 342 / 양옆 310) */
  wide?: boolean;
};

const SAMPLES: Sample[] = [
  {
    icon: MessageCircle,
    title: '새 답장이 달렸어요',
    time: '3분 전',
    body: '“슈크림은 아직 있나요?”',
    iconColor: '#FFFFFF',
    background: Palette.green,
  },
  {
    icon: Check,
    title: '메모가 공개됐어요',
    time: '12분 전',
    body: '24시간 동안 이 근처에서 볼 수 있어요',
    iconColor: '#FFFFFF',
    background: Palette.primary,
    wide: true,
  },
  {
    icon: PawPrint,
    title: '반응이 도착했어요',
    time: '1시간 전',
    body: '누군가 발바닥을 남겼어요',
    iconColor: Palette.green,
    background: Palette.brandSoft,
  },
];

/**
 * 시작하기 - 알림 권한 안내.
 * 푸시 알림(3단계)을 붙일 때 '알림 켜기'에서 시스템 권한을 요청합니다.
 * 지금은 알림 모듈(expo-notifications)이 앱에 없어 안내만 보여 주고 넘어갑니다.
 */
export default function NotificationPermissionScreen() {
  const router = useRouter();
  // 시작하기 묶음을 닫고 지도로 돌아갑니다.
  const done = () => router.back();

  return (
    <PermissionIntro
      art={
        <View style={styles.samples}>
          {SAMPLES.map((item) => (
            <View key={item.title} style={[styles.card, { width: item.wide ? 342 : 310 }]}>
              <View style={[styles.icon, { backgroundColor: item.background }]}>
                <item.icon size={18} color={item.iconColor} strokeWidth={2.2} />
              </View>
              <View style={styles.cardText}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.time}>{item.time}</Text>
                </View>
                <Text style={styles.body} numberOfLines={1}>
                  {item.body}
                </Text>
              </View>
            </View>
          ))}
        </View>
      }
      title={'답장이 오면\n바로 알려드려요'}
      description={'내가 남긴 메모와 참여한 대화의\n새 소식만 보내요.'}
      actionLabel="알림 켜기"
      onAction={done}
      onLater={done}
    />
  );
}

const styles = StyleSheet.create({
  samples: { alignItems: 'center', gap: 10 },
  card: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 10,
    paddingRight: 20,
    borderRadius: 30,
    backgroundColor: Palette.surface,
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  cardText: { flex: 1, gap: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: Fonts.semiBold, fontSize: 13, color: Palette.text },
  time: { fontFamily: Fonts.regular, fontSize: 11, color: Palette.textSecondary },
  body: { fontFamily: Fonts.regular, fontSize: 12, color: Palette.textSecondary },
});
