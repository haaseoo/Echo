import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton, TextButton } from '@/components/settings';
import { Color, Fonts, Space, Typography } from '@/constants/theme';

/** 시작하기 권한 안내 화면 틀 (피그마 「위치 권한 안내」「알림 권한 안내」): 그림 + 제목 + 설명, 아래 버튼 두 개 */
export function PermissionIntro({
  art,
  title,
  description,
  actionLabel,
  onAction,
  onLater,
}: {
  art: ReactNode;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  onLater: () => void;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.center}>
        {art}
        <View style={styles.text}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        {/* 주요 버튼 위, '나중에 할게요'는 그 아래 (2026-11-16 요청) */}
        <PrimaryButton label={actionLabel} onPress={onAction} />
        <TextButton label="나중에 할게요" onPress={onLater} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Color.bg.layerBasement, paddingHorizontal: Space.x6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 56 },
  text: { alignItems: 'center', gap: Space.x3 },
  title: {
    fontFamily: Fonts.semiBold,
    ...Typography.display,
    lineHeight: 38,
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
  actions: { gap: Space.x2, paddingBottom: Space.x2 },
});
