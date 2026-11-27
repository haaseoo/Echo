import { StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Palette } from '@/constants/theme';
import { useServerHealth } from '@/hooks/use-server-health';
import { API_URL } from '@/lib/api';

/** 개발 중에만 보이는 작은 서버 상태 표시. 점 색과 주소 한 줄만 보여 줍니다. */
export function ServerStatus() {
  const result = useServerHealth();

  let label = '확인 중';
  let healthy = false;
  if (result.state === 'unreachable') {
    label = '연결 안 됨';
  } else if (result.state === 'loaded') {
    healthy = result.health.status === 'ok';
    label = healthy ? '서버 정상' : 'DB 오류';
  }

  return (
    <View style={styles.pill}>
      <View style={[styles.dot, { backgroundColor: healthy ? Colors.brand : Colors.accent }]} />
      <Text style={styles.text} numberOfLines={1}>
        {label} · {API_URL.replace(/^https?:\/\//, '')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontFamily: Fonts.regular, fontSize: 11, color: Palette.textSecondary },
});
