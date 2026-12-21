import { StyleSheet, Text, View } from 'react-native';

import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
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
      <View
        style={[styles.dot, { backgroundColor: healthy ? Color.bg.brandSolid : Color.fg.critical }]}
      />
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
    gap: Space.x1_5,
    paddingHorizontal: Space.x2,
    paddingVertical: Space.x1,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },
  dot: { width: 6, height: 6, borderRadius: Radius.full },
  text: { fontFamily: Fonts.regular, ...Typography.caption2, color: Color.fg.neutralMuted },
});
