import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import logo from '@/assets/images/logo.png';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
import { api, ApiRequestError } from '@/lib/api';
import { clearKakaoSession, getKakaoAccessToken, KakaoNotConfiguredError } from '@/lib/kakao-login';
import { clearNaverSession, getNaverAccessToken, NaverNotConfiguredError } from '@/lib/naver-login';
import { isLoginCancelled, loginErrorKind, loginFailureMessage } from '@/lib/social-login';

/** 제공자별 앱 로그인. 서버에는 제공자 SDK가 준 액세스 토큰만 보냅니다. */
const PROVIDERS = {
  kakao: {
    label: '카카오',
    getToken: getKakaoAccessToken,
    clearSession: clearKakaoSession,
    isNotConfigured: (err: unknown) => err instanceof KakaoNotConfiguredError,
    envHint: 'KAKAO_NATIVE_APP_KEY',
  },
  naver: {
    label: '네이버',
    getToken: getNaverAccessToken,
    clearSession: clearNaverSession,
    isNotConfigured: (err: unknown) => err instanceof NaverNotConfiguredError,
    envHint: 'NAVER_CLIENT_ID와 NAVER_CLIENT_SECRET',
  },
} as const;

/**
 * 시작하기 - 로그인 (피그마 「로그인」).
 * 카카오·네이버 앱 로그인과, 개발 빌드에서는 새 테스트 계정으로 들어갈 수 있습니다.
 */
export default function LoginScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const afterLogin = async () => {
    // 로그인 다음에는 서비스 소개 → 위치 안내 순서로 이어집니다. 알림은 첫 메모 게시 후에 묻습니다.
    router.replace('/onboarding/intro');
  };

  /** 개발 빌드 전용: 누를 때마다 빈 계정을 새로 만듭니다 (사용성 평가에서 참가자마다 새로 시작). */
  const devLogin = async () => {
    setBusy(true);
    try {
      await api.devLogin(`p-${Date.now().toString(36)}`);
      await afterLogin();
    } catch (err) {
      const notEnabled = err instanceof ApiRequestError && err.status === 404;
      Alert.alert(
        '로그인하지 못했어요',
        notEnabled
          ? '서버의 개발용 로그인이 꺼져 있어요. 루트 .env의 DEV_LOGIN_ENABLED를 확인하세요.'
          : '서버에 연결할 수 없어요.',
      );
    } finally {
      setBusy(false);
    }
  };

  const socialLogin = async (provider: keyof typeof PROVIDERS) => {
    const { label, getToken, clearSession, isNotConfigured, envHint } = PROVIDERS[provider];
    setBusy(true);
    try {
      const providerToken = await getToken();
      const { restored } = await api.socialLogin(provider, providerToken);
      if (restored) {
        Alert.alert('계정을 되찾았어요', '탈퇴하기 전의 계정으로 다시 들어왔어요.');
      }
      await afterLogin();
    } catch (err) {
      if (isLoginCancelled(err)) return;
      // 개발 중에만, 토큰 없이 오류 종류만 Metro 로그에 남겨 원인을 찾을 수 있게 합니다.
      if (__DEV__) console.warn(`[${label} 로그인] 실패 종류:`, loginErrorKind(err));
      Alert.alert(
        '로그인하지 못했어요',
        isNotConfigured(err)
          ? `이 앱에는 ${label} 설정이 없어요. apps/mobile/.env의 ${envHint}를 확인하고 앱을 다시 만들어 주세요.`
          : loginFailureMessage(err),
      );
    } finally {
      // 서버 확인이 끝났으니 기기의 SDK에 남은 로그인 정보는 지웁니다.
      void clearSession();
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.hero}>
        <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="echo." />
        <Text style={styles.title}>이 장소에 남겨진{'\n'}이야기를 만나요</Text>
        <Text style={styles.description}>
          같은 자리에 있는 사람만 볼 수 있고,{'\n'}24시간이 지나면 사라져요.
        </Text>
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void socialLogin('kakao')}
          style={[styles.social, { backgroundColor: '#FEE500' }]}
        >
          <Text style={[styles.socialLabel, { color: '#191919' }]}>
            {busy ? '들어가는 중…' : '카카오로 계속하기'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void socialLogin('naver')}
          style={[styles.social, { backgroundColor: '#03C75A' }]}
        >
          <Text style={[styles.socialLabel, { color: '#FFFFFF' }]}>
            {busy ? '들어가는 중…' : '네이버로 계속하기'}
          </Text>
        </Pressable>
        {__DEV__ && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void devLogin()}
            style={[styles.social, { backgroundColor: Color.bg.neutralSolid }]}
          >
            <Text style={[styles.socialLabel, { color: '#FFFFFF' }]}>
              {busy ? '들어가는 중…' : '새 테스트 계정으로 시작하기'}
            </Text>
          </Pressable>
        )}
        <Text style={styles.terms}>
          계속하면 Echo의{' '}
          <Text style={styles.link} onPress={() => router.push('/settings/policy?doc=terms')}>
            이용약관
          </Text>
          과{'\n'}
          <Text style={styles.link} onPress={() => router.push('/settings/policy?doc=privacy')}>
            개인정보 처리방침
          </Text>
          에 동의하게 돼요.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.close}
        >
          <Text style={styles.closeLabel}>나중에 할게요</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Color.bg.layerBasement, paddingHorizontal: Space.x6 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Space.x4 },
  // assets/images/logo.png 비율(887×282)
  logo: { width: 132, height: 42, marginBottom: Space.x2 },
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
  actions: { gap: Space.x2_5, paddingBottom: Space.x2 },
  social: { height: 56, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  socialLabel: { fontFamily: Fonts.semiBold, ...Typography.body1 },
  terms: {
    fontFamily: Fonts.regular,
    ...Typography.label2,
    lineHeight: 23,
    color: Color.fg.neutralMuted,
    textAlign: 'center',
    marginTop: Space.x2,
  },
  link: { textDecorationLine: 'underline' },
  close: { alignSelf: 'center', height: 44, justifyContent: 'center', paddingHorizontal: Space.x4 },
  closeLabel: { fontFamily: Fonts.regular, ...Typography.label2, color: Color.fg.neutralMuted },
});
