import type { ArchiveItem } from '@echo/shared';
import { Bookmark, MapPin } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
import { footerLabel, remainingLabel } from '@/lib/archive';

const SECONDARY = Color.fg.neutralMuted;

/** 아카이브 메모 카드 (피그마 「아카이브 - 내 메모 · 목록」). 공개 중인 메모만 눌러서 상세로 갑니다. */
export function ArchiveCard({
  item,
  now,
  onPress,
  inset = true,
}: {
  item: ArchiveItem;
  now: Date;
  onPress: (item: ArchiveItem) => void;
  /** 목록에서 좌우 여백을 카드가 직접 가질지. 부모가 여백을 주면 false */
  inset?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={item.memoId ? 'button' : undefined}
      disabled={!item.memoId}
      onPress={() => onPress(item)}
      style={({ pressed }) => [styles.card, inset && styles.inset, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View style={styles.place}>
          <MapPin size={16} color={SECONDARY} strokeWidth={2} />
          <Text style={styles.placeText} numberOfLines={1}>
            {item.placeName ?? '어딘가'}
          </Text>
        </View>
        {item.kind === 'scrap' ? (
          <Bookmark
            size={20}
            color={Color.fg.brandVivid}
            fill={Color.bg.brandSolid}
            strokeWidth={2}
          />
        ) : item.status === 'live' && item.expiresAt ? (
          <View style={styles.chip}>
            <Text style={styles.chipText}>공개 중 · {remainingLabel(item.expiresAt, now)}</Text>
          </View>
        ) : (
          <View style={[styles.chip, styles.chipMuted]}>
            <Text style={[styles.chipText, styles.chipTextMuted]}>
              {item.status === 'review' ? '검토 중' : '공개 종료'}
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.body}>{item.body}</Text>
      <Text style={styles.meta}>{footerLabel(item, now)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.card,
    paddingHorizontal: Space.x5,
    paddingVertical: Space.x4_5,
    gap: Space.x3,
  },
  inset: { marginHorizontal: Space.x5 },
  pressed: { opacity: 0.7 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Space.x2,
  },
  place: { flexDirection: 'row', alignItems: 'center', gap: Space.x1, flexShrink: 1 },
  placeText: { fontFamily: Fonts.regular, ...Typography.label1, color: SECONDARY, flexShrink: 1 },
  chip: {
    backgroundColor: Color.bg.brandWeak,
    borderRadius: Radius.full,
    paddingHorizontal: Space.x2_5,
    paddingVertical: Space.x1,
  },
  chipText: { fontFamily: Fonts.semiBold, ...Typography.caption1, color: Color.fg.brand },
  chipMuted: { backgroundColor: Color.bg.neutralWeak },
  chipTextMuted: { color: SECONDARY },
  body: { fontFamily: Fonts.regular, ...Typography.body1, lineHeight: 26, color: Color.fg.neutral },
  meta: { fontFamily: Fonts.regular, ...Typography.label2, color: SECONDARY },
});
