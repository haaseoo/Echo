import { Bell, Check, CircleAlert, MapPin, MessageCircle, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Palette } from '@/constants/theme';

const ICONS = {
  bell: Bell,
  check: Check,
  alert: CircleAlert,
  pin: MapPin,
  message: MessageCircle,
} as const;

type Action = { label: string; onPress: () => void };

/**
 * 지도 상단(로고 아래)에 뜨는 안내 카드 (피그마 「안내」: 게시 완료, 확인 지연, 100m 밖, 권한 거부, 메모 없음).
 * 흰 카드 + 연한 그린 원 아이콘 + 제목·설명. 버튼은 오른쪽 작은 알약(action) 또는 아래 넓은 알약(wideAction).
 */
export function MapToast({
  icon,
  title,
  description,
  action,
  wideAction,
  onClose,
  emphasis = false,
}: {
  /** 게시 완료·확인 지연처럼 결과를 알리는 안내는 제목을 16으로 (피그마), 나머지는 15 */
  emphasis?: boolean;
  icon: keyof typeof ICONS;
  title: string;
  description?: string;
  action?: Action;
  wideAction?: Action;
  onClose?: () => void;
}) {
  const Icon = ICONS[icon];
  const alert = icon === 'alert';
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.row}>
        <View style={[styles.icon, alert && styles.iconAlert]}>
          <Icon size={18} color={alert ? Palette.danger : Palette.green} strokeWidth={2.2} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, emphasis && styles.titleEmphasis]}>{title}</Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
        </View>
        {action && (
          <Pressable accessibilityRole="button" onPress={action.onPress} style={styles.action}>
            <Text style={styles.actionLabel}>{action.label}</Text>
          </Pressable>
        )}
        {onClose && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            onPress={onClose}
            hitSlop={10}
          >
            <X size={18} color={Palette.textSecondary} strokeWidth={2} />
          </Pressable>
        )}
      </View>
      {wideAction && (
        <Pressable
          accessibilityRole="button"
          onPress={wideAction.onPress}
          style={[styles.action, styles.wide]}
        >
          <Text style={styles.actionLabel}>{wideAction.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 22,
    padding: 16,
    gap: 12,
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Palette.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  iconAlert: { backgroundColor: Palette.dangerSoft },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: Fonts.semiBold, fontSize: 15, lineHeight: 22, color: Palette.text },
  titleEmphasis: { fontSize: 16 },
  description: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: Palette.textSecondary,
  },
  action: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wide: { alignSelf: 'stretch' },
  actionLabel: { fontFamily: Fonts.semiBold, fontSize: 14, color: Palette.textOnPrimary },
});
