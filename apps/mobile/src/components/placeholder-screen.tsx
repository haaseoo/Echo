import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import logo from '@/assets/images/logo.png';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  title: string;
  description: string;
  children?: ReactNode;
};

export function PlaceholderScreen({ title, description, children }: Props) {
  const theme = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.content}>
        <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="echo." />
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        <Text style={{ color: theme.textSecondary }}>{description}</Text>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, padding: Spacing.four, gap: Spacing.three },
  // assets/images/logo.png 비율(887×282)에 맞춘 크기입니다.
  // 로고와 아래 제목 사이를 다른 항목 간격보다 10px 더 띄웁니다.
  logo: { width: 88, height: 28, marginBottom: 10 },
  title: { fontSize: 22, fontWeight: '600' },
});
