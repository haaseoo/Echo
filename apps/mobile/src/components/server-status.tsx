import { StyleSheet, Text, View } from 'react-native';

import { Colors, Spacing } from '@/constants/theme';
import { useServerHealth } from '@/hooks/use-server-health';
import { useTheme } from '@/hooks/use-theme';
import { API_URL } from '@/lib/api';

export function ServerStatus() {
  const theme = useTheme();
  const result = useServerHealth();

  let label = '서버 확인 중';
  let healthy = false;
  if (result.state === 'unreachable') {
    label = '서버에 연결할 수 없음';
  } else if (result.state === 'loaded') {
    healthy = result.health.status === 'ok';
    label = healthy ? `서버 정상 · PostGIS ${result.health.postgis}` : '서버 응답, DB 오류';
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.surface }]}>
      <View style={styles.row}>
        <View style={[styles.dot, { backgroundColor: healthy ? Colors.brand : Colors.accent }]} />
        <Text style={{ color: theme.text }}>{label}</Text>
      </View>
      <Text style={[styles.url, { color: theme.textSecondary }]}>{API_URL}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', borderRadius: 12, padding: Spacing.three, gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 10, height: 10, borderRadius: 5 },
  url: { fontSize: 12 },
});
