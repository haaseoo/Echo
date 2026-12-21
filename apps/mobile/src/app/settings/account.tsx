import { LogOut, MessageCircle, UserRound } from 'lucide-react-native';
import { Alert, Text } from 'react-native';
import { useRouter } from 'expo-router';

import { Card, Row, SettingsScreen, settingsText, TextButton } from '@/components/settings';
import { joinedLabel, PROVIDER_LABELS, useMe } from '@/hooks/use-me';
import { api } from '@/lib/api';

/** 계정 정보. Echo는 이름·이메일·사진을 받지 않으므로 고칠 개인정보가 없고 보기만 합니다. */
export default function AccountScreen() {
  const router = useRouter();
  const { me } = useMe();
  const provider = me?.providers[0];

  const logout = () =>
    Alert.alert('로그아웃할까요?', undefined, [
      { text: '취소', style: 'cancel' },
      {
        text: '로그아웃',
        style: 'destructive',
        // 세션이 지워지면 탭 레이아웃이 열린 화면을 모두 닫고 시작하기(로그인)를 띄웁니다.
        onPress: () => void api.logout(),
      },
    ]);

  return (
    <SettingsScreen
      title="계정 정보"
      // 피그마 「계정 정보」: 로그아웃은 목록 항목, 맨 아래에는 회색 글자 '회원 탈퇴'만 둡니다.
      footer={<TextButton label="회원 탈퇴" onPress={() => router.push('/settings/withdraw')} />}
    >
      <Card>
        <Row
          icon={MessageCircle}
          title="로그인 수단"
          value={provider ? PROVIDER_LABELS[provider] : ''}
          arrow={false}
          divider
        />
        <Row
          icon={UserRound}
          title="가입일"
          value={me ? joinedLabel(me.createdAt) : ''}
          arrow={false}
        />
      </Card>
      <Card>
        <Row icon={LogOut} title="로그아웃" arrow={false} onPress={logout} />
      </Card>
      <Card padded>
        <Text style={settingsText.strong}>Echo가 저장하는 정보</Text>
        <Text style={settingsText.body}>
          로그인한 소셜 서비스와 그 서비스의 고유 번호만 저장해요. 이름, 이메일, 프로필 사진은 받지
          않아요.
        </Text>
        <Text style={settingsText.body}>메모와 답장의 닉네임은 대화마다 자동으로 정해져요.</Text>
      </Card>
    </SettingsScreen>
  );
}
