import { useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, TextButton } from '@/components/settings';
import { Color, Fonts, Space, Typography } from '@/constants/theme';
import { splitUrl } from '@/lib/links';

/**
 * 링크 확인 시트. 메모·답장의 링크를 누르면 바로 열지 않고 주소를 먼저 보여 줍니다 (피싱 방지).
 * 시트·글자·버튼은 답장 알림 요청 시트(notification-ask)와 같습니다. 위의 알림 예시가 없어 왼쪽으로 쏠려 보이므로
 * 글자만 가운데 정렬합니다 (2026-12-04).
 */
export default function LinkScreen() {
  const router = useRouter();
  const { href } = useLocalSearchParams<{ href?: string }>();
  const url = typeof href === 'string' && /^https?:\/\//i.test(href) ? href : null;
  const parts = url ? splitUrl(url) : null;
  const close = () => router.back();

  return (
    <View style={styles.sheet}>
      <View style={styles.text}>
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          이 링크가 안전한지 확인하세요
        </Text>
        <Text style={styles.description}>
          {'다른 사람이 남긴 링크예요.\n원하는 곳으로 연결되는지 주소를 확인하세요.'}
        </Text>
        <Text style={styles.url} numberOfLines={3}>
          {parts ? (
            <>
              {parts.scheme}
              <Text style={styles.host}>{parts.host}</Text>
              {parts.rest}
            </>
          ) : (
            url
          )}
        </Text>
      </View>

      <View style={styles.actions}>
        <PrimaryButton
          label="링크 열기"
          disabled={!url}
          onPress={() => {
            close();
            if (url) void Linking.openURL(url).catch(() => undefined);
          }}
        />
        <TextButton label="취소" onPress={close} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: Space.x5,
    paddingTop: Space.x7,
    paddingBottom: Space.x1,
    gap: Space.x5,
  },
  // 제목 위 여백을 답장 알림보다 조금 더 둡니다 (2026-12-04).
  text: { gap: Space.x3, alignItems: 'center', marginTop: Space.x3 },
  title: {
    fontFamily: Fonts.semiBold,
    // 한 줄에 들어가도록 26 대신 24
    ...Typography.heading1,
    lineHeight: 32,
    letterSpacing: -0.48,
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
  url: {
    fontFamily: Fonts.regular,
    ...Typography.body2,
    lineHeight: 25,
    color: Color.fg.neutralMuted,
    textAlign: 'center',
  },
  host: { fontFamily: Fonts.semiBold, color: Color.fg.neutral },
  // 답장 알림 시트와 같이 버튼만 바닥 쪽으로 내립니다.
  actions: { gap: Space.x2, alignItems: 'stretch', marginTop: Space.x4, marginBottom: -16 },
});
