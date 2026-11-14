import { CalendarDays, UserRound } from 'lucide-react-native';
import { Alert, Text } from 'react-native';
import { useRouter } from 'expo-router';

import {
  Card,
  PrimaryButton,
  Row,
  SettingsScreen,
  settingsText,
  TextButton,
} from '@/components/settings';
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
        onPress: () => {
          void api.logout();
          router.back();
        },
      },
    ]);

  return (
    <SettingsScreen
      title="계정 정보"
      footer={
        <>
          <PrimaryButton label="로그아웃" onPress={logout} />
          <TextButton
            label="회원 탈퇴"
            onPress={() => router.push('/settings/withdraw')}
            destructive
          />
        </>
      }
    >
      <Card>
        <Row
          icon={UserRound}
          title="로그인 수단"
          value={provider ? PROVIDER_LABELS[provider] : ''}
          arrow={false}
          divider
        />
        <Row
          icon={CalendarDays}
          title="가입일"
          value={me ? joinedLabel(me.createdAt) : ''}
          arrow={false}
        />
      </Card>
      <Card padded>
        <Text style={settingsText.strong}>Echo가 저장하는 정보</Text>
        <Text style={settingsText.body}>
          로그인한 소셜 서비스와 그 서비스의 고유 번호만 저장해요. 이름, 이메일, 프로필 사진은 받지
          않아요.
        </Text>
        <Text style={settingsText.body}>
          메모와 답장의 닉네임은 대화마다 자동으로 정해져서 바꿀 수 없어요.
        </Text>
      </Card>
    </SettingsScreen>
  );
}
