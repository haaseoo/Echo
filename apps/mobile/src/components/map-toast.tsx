import { Bell, Bookmark, Check, CircleAlert, MapPin, MessageCircle } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CloseButton } from '@/components/close-button';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';

const ICONS = {
  bell: Bell,
  bookmark: Bookmark,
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
  tone = 'brand',
}: {
  /** neutral: 할 수 없는 일을 알리는 안내(예: 멀어서 못 여는 메모)는 아이콘을 회색으로 */
  tone?: 'brand' | 'neutral';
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
  const neutral = tone === 'neutral';
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.row}>
        <View
          style={[styles.icon, alert && styles.iconAlert, !alert && neutral && styles.iconNeutral]}
        >
          <Icon
            size={18}
            color={
              alert ? Color.fg.critical : neutral ? Color.fg.neutralMuted : Color.fg.brandVivid
            }
            strokeWidth={2.2}
          />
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
        {onClose && <CloseButton variant="card" onPress={onClose} />}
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
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.floatingCard,
    padding: Space.x4,
    gap: Space.x3,
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.x3 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.brandWeak,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconAlert: { backgroundColor: Color.bg.criticalWeak },
  iconNeutral: { backgroundColor: Color.bg.neutralWeak },
  text: { flex: 1, gap: Space.x0_5 },
  title: {
    fontFamily: Fonts.semiBold,
    ...Typography.body2,
    lineHeight: 23,
    color: Color.fg.neutral,
  },
  titleEmphasis: { ...Typography.body1 },
  description: {
    fontFamily: Fonts.regular,
    ...Typography.label2,
    lineHeight: 23,
    color: Color.fg.neutralMuted,
  },
  action: {
    height: 36,
    paddingHorizontal: Space.x3_5,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.neutralSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wide: { alignSelf: 'stretch' },
  actionLabel: { fontFamily: Fonts.semiBold, ...Typography.label1, color: Color.fg.onSolid },
});
