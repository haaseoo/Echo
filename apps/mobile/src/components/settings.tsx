import { useRouter } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SheetHandle } from '@/components/sheet-handle';
import { Fonts, Palette } from '@/constants/theme';

/** 설정 화면 틀: 밝은 회색 바탕, 뒤로 버튼 아래 큰 제목 (피그마 마이페이지 상세), 스크롤되는 내용, 아래 고정 영역(선택) */
export function SettingsScreen({
  title,
  back = true,
  handle = false,
  children,
  footer,
  tabBar = false,
}: {
  title: string;
  /** 떠 있는 하단 탭바 위에 그리는 탭 화면(마이페이지). 내용이 짧으면 마지막 요소가 탭바 바로 위에 붙습니다. */
  tabBar?: boolean;
  back?: boolean;
  /** 아래로 밀어 닫는 시트(모달)로 띄울 때 맨 위 손잡이 */
  handle?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const router = useRouter();
  return (
    <SafeAreaView edges={tabBar ? ['top'] : ['top', 'bottom']} style={styles.screen}>
      {handle && <SheetHandle />}
      <View style={[styles.header, !back && styles.largeHeader]}>
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="뒤로"
            onPress={() => router.back()}
            style={styles.back}
          >
            <ChevronLeft size={22} color={Palette.text} strokeWidth={2} />
          </Pressable>
        )}
        <Text style={back ? styles.title : styles.largeTitle} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, tabBar && styles.tabContent]}>
        {children}
      </ScrollView>
      {footer && <View style={styles.footer}>{footer}</View>}
    </SafeAreaView>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

/** 흰 카드. 안의 목록 줄은 구분선으로 나눕니다 (마지막 줄은 선 없음). */
export function Card({ children, padded = false }: { children: ReactNode; padded?: boolean }) {
  return <View style={[styles.card, padded && styles.cardPadded]}>{children}</View>;
}

type RowProps = {
  icon?: LucideIcon;
  title: string;
  value?: string;
  /** 다음 화면으로 가는 줄이면 true (오른쪽 화살표) */
  arrow?: boolean;
  divider?: boolean;
  destructive?: boolean;
  onPress?: () => void;
};

/** 목록 줄(설정 항목): 아이콘 22 + 제목 + 값 + 화살표 */
export function Row({
  icon: Icon,
  title,
  value,
  arrow = true,
  divider,
  onPress,
  destructive,
}: RowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {Icon && <Icon size={22} color={Palette.text} strokeWidth={2} />}
      <Text style={[styles.rowTitle, destructive && { color: Palette.danger }]}>{title}</Text>
      {value !== undefined && <Text style={styles.rowValue}>{value}</Text>}
      {arrow && <ChevronRight size={18} color={Palette.textSecondary} strokeWidth={2} />}
      {divider && <View style={[styles.divider, { left: Icon ? 56 : 20 }]} />}
    </Pressable>
  );
}

export function SwitchRow({
  title,
  description,
  value,
  onValueChange,
  disabled,
}: {
  title: string;
  description?: string;
  value: boolean;
  onValueChange?: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.switchText}>
        <Text style={styles.rowTitleText}>{title}</Text>
        {description && <Text style={styles.small}>{description}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: Palette.green }}
        accessibilityLabel={title}
      />
    </View>
  );
}

/** 체크 표시가 붙은 안내 문장 */
export function CheckLine({
  children,
  color = Palette.textBrand,
}: {
  children: string;
  color?: string;
}) {
  return (
    <View style={styles.checkLine}>
      <Check size={18} color={color} strokeWidth={2.5} />
      <Text style={styles.checkText}>{children}</Text>
    </View>
  );
}

/** 주요 버튼: 검정 알약 56 */
export function PrimaryButton({
  label,
  onPress,
  disabled,
  destructive,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** 탈퇴처럼 되돌리기 어려운 동작은 빨간 버튼 */
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        destructive && styles.danger,
        disabled && styles.primaryDisabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.primaryLabel}>{label}</Text>
    </Pressable>
  );
}

/** 보조 버튼: 회색 글자. 탈퇴처럼 되돌리기 어려운 동작은 빨간 글자 */
export function TextButton({
  label,
  onPress,
  destructive,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.textButton}>
      <Text style={[styles.textButtonLabel, destructive && { color: Palette.danger }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export const settingsText = StyleSheet.create({
  body: { fontFamily: Fonts.regular, fontSize: 15, lineHeight: 23, color: Palette.textSecondary },
  strong: { fontFamily: Fonts.semiBold, fontSize: 14, color: Palette.text },
  big: { fontFamily: Fonts.regular, fontSize: 17, lineHeight: 27, color: Palette.text },
  small: { fontFamily: Fonts.regular, fontSize: 13, lineHeight: 20, color: Palette.textSecondary },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.background },
  // 뒤로 버튼 → 그 아래 제목 → 내용 (피그마 「계정 정보」「알림 설정」 등: 사이 간격 20)
  header: {
    alignItems: 'flex-start',
    gap: 20,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
  },
  /** 탭 화면의 큰 제목(마이페이지)은 첫 카드와 조금 더 띄웁니다. */
  largeHeader: { paddingBottom: 26 },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: Fonts.semiBold, fontSize: 26, letterSpacing: -0.52, color: Palette.text },
  largeTitle: { fontFamily: Fonts.semiBold, fontSize: 24, color: Palette.text },
  content: { paddingHorizontal: 20, paddingBottom: 40, gap: 14 },
  // iOS 26 탭바는 화면 아래에서 약 81 높이로 떠 있습니다. 그 바로 위까지 내용을 채웁니다.
  tabContent: { flexGrow: 1, paddingBottom: 84 },
  footer: { paddingHorizontal: 20, paddingBottom: 12, gap: 4 },
  sectionLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 16,
    color: Palette.textSecondary,
    marginTop: 4,
  },
  card: { backgroundColor: Palette.surface, borderRadius: 24, overflow: 'hidden' },
  cardPadded: { paddingHorizontal: 20, paddingVertical: 18, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingLeft: 20,
    paddingRight: 16,
    paddingVertical: 14,
  },
  pressed: { opacity: 0.6 },
  rowTitle: { flex: 1, fontFamily: Fonts.regular, fontSize: 17, color: Palette.text },
  rowTitleText: { fontFamily: Fonts.regular, fontSize: 17, color: Palette.text },
  rowValue: { fontFamily: Fonts.regular, fontSize: 15, color: Palette.textSecondary },
  divider: {
    position: 'absolute',
    right: 16,
    bottom: 0,
    height: StyleSheet.hairlineWidth * 2,
    backgroundColor: Palette.divider,
  },
  switchText: { flex: 1, gap: 2 },
  small: { fontFamily: Fonts.regular, fontSize: 13, lineHeight: 20, color: Palette.textSecondary },
  checkLine: { flexDirection: 'row', gap: 10 },
  checkText: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 15,
    lineHeight: 23,
    color: Palette.text,
  },
  primary: {
    height: 56,
    borderRadius: 28,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  danger: { backgroundColor: Palette.danger },
  primaryDisabled: { opacity: 0.3 },
  primaryLabel: { fontFamily: Fonts.semiBold, fontSize: 16, color: Palette.textOnPrimary },
  textButton: { alignSelf: 'center', height: 48, paddingHorizontal: 16, justifyContent: 'center' },
  textButtonLabel: { fontFamily: Fonts.regular, fontSize: 13, color: Palette.textSecondary },
});
