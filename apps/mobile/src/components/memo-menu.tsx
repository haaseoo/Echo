import { EyeOff, Flag, Pencil, Trash2, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GlassSheetModal } from '@/components/glass-sheet-modal';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';

type Item = { icon: LucideIcon; label: string; onPress: () => void; destructive?: boolean };

/**
 * 메모 더보기: 메모 상세 위에 어두운 막 + 짧은 메뉴 시트 (디자인 규칙 「화면 구조」). 바탕은 Liquid Glass.
 * 내 메모는 수정(게시 후 10분 안)·삭제, 다른 사람 메모는 신고·이 사람 숨기기입니다.
 * 답장에도 씁니다. 답장은 수정이 없어 onEdit를 넘기지 않습니다.
 */
export function MemoMenu({
  visible,
  isMine,
  onClose,
  onEdit,
  onDelete,
  onReport,
  onHide,
}: {
  visible: boolean;
  isMine: boolean;
  onClose: () => void;
  onEdit?: () => void;
  onDelete: () => void;
  onReport: () => void;
  onHide: () => void;
}) {
  const items: Item[] = isMine
    ? [
        ...(onEdit ? [{ icon: Pencil, label: '수정하기', onPress: onEdit }] : []),
        { icon: Trash2, label: '삭제하기', onPress: onDelete, destructive: true },
      ]
    : [
        { icon: Flag, label: '신고하기', onPress: onReport, destructive: true },
        { icon: EyeOff, label: '이 사람 숨기기', onPress: onHide },
      ];

  return (
    <GlassSheetModal visible={visible} onClose={onClose} fallbackColor={Color.bg.layerBasement}>
      <View style={styles.card}>
        {items.map((item, index) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            onPress={() => {
              onClose();
              item.onPress();
            }}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
          >
            <item.icon
              size={22}
              color={item.destructive ? Color.fg.critical : Color.fg.neutral}
              strokeWidth={2}
            />
            <Text style={[styles.label, item.destructive && { color: Color.fg.critical }]}>
              {item.label}
            </Text>
            {index < items.length - 1 && <View style={styles.divider} />}
          </Pressable>
        ))}
      </View>
      {isMine && onEdit && (
        <Text style={styles.note}>수정은 게시 후 10분 안에만 할 수 있어요.</Text>
      )}
    </GlassSheetModal>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Color.bg.layerDefault, borderRadius: Radius.card, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.x3_5,
    minHeight: 56,
    paddingHorizontal: Space.x5,
  },
  label: { fontFamily: Fonts.regular, ...Typography.headline, color: Color.fg.neutral },
  divider: {
    position: 'absolute',
    left: 56,
    right: 16,
    bottom: 0,
    height: StyleSheet.hairlineWidth * 2,
    backgroundColor: Color.stroke.neutral,
  },
  note: {
    fontFamily: Fonts.regular,
    ...Typography.label2,
    color: Color.fg.neutralMuted,
    textAlign: 'center',
  },
});
