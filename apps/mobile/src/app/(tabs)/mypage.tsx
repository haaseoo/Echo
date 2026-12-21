import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import {
  Bell,
  CircleHelp,
  FileText,
  Info,
  LogOut,
  Megaphone,
  Navigation,
  UserRound,
} from 'lucide-react-native';
import { Alert, StyleSheet, View } from 'react-native';

import { Card, Row, SectionLabel, SettingsScreen, TextButton } from '@/components/settings';
import { useLocationPermission } from '@/hooks/use-location-permission';
import { PROVIDER_LOGIN_LABELS, useMe } from '@/hooks/use-me';
import { api } from '@/lib/api';

const notReady = () => Alert.alert('준비 중이에요', '곧 열어 둘게요.');

/** 마이페이지: 계정, 알림·권한, 안내, 로그아웃, 회원 탈퇴 (피그마 「마이페이지 (하단 탭)」) */
export default function MyPageScreen() {
  const router = useRouter();
  const { me, loggedIn } = useMe();
  const location = useLocationPermission();
  const provider = me?.providers[0];

  const logout = () =>
    Alert.alert('로그아웃할까요?', undefined, [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: () => void api.logout() },
    ]);

  return (
    <SettingsScreen title="마이페이지" back={false} tabBar>
      <Card>
        {loggedIn ? (
          <Row
            icon={UserRound}
            title={provider ? PROVIDER_LOGIN_LABELS[provider] : '불러오는 중'}
            value="계정 정보"
            onPress={() => router.push('/settings/account')}
          />
        ) : (
          <Row
            icon={UserRound}
            title="로그인하기"
            value="시작하기"
            onPress={() => router.push('/onboarding')}
          />
        )}
      </Card>

      <SectionLabel>알림·권한</SectionLabel>
      <Card>
        <Row
          icon={Bell}
          title="알림 설정"
          value={me ? (me.notifyReplies ? '켜짐' : '꺼짐') : undefined}
          divider
          onPress={() => router.push('/settings/notifications')}
        />
        <Row
          icon={Navigation}
          title="위치 권한"
          value={location ? (location.granted ? '앱 사용 중' : '꺼짐') : undefined}
          onPress={() => router.push('/settings/location')}
        />
      </Card>

      <SectionLabel>안내</SectionLabel>
      <Card>
        <Row icon={Megaphone} title="공지사항" divider onPress={notReady} />
        <Row icon={CircleHelp} title="문의하기" divider onPress={notReady} />
        <Row
          icon={FileText}
          title="약관 및 정책"
          divider
          onPress={() => router.push('/settings/policies')}
        />
        <Row icon={Info} title="앱 버전" value={Constants.expoConfig?.version} arrow={false} />
      </Card>

      {loggedIn && (
        <>
          <Card>
            <Row icon={LogOut} title="로그아웃" arrow={false} onPress={logout} />
          </Card>
          {/* 내용이 짧아도 회원 탈퇴는 맨 아래(탭바 바로 위)에 둡니다. */}
          <View style={styles.bottom}>
            <TextButton
              label="회원 탈퇴"
              onPress={() => router.push('/settings/withdraw')}
              destructive
            />
          </View>
        </>
      )}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  bottom: { marginTop: 'auto' },
});
