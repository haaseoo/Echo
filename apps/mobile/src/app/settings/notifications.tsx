import { Text } from 'react-native';

import { Card, SectionLabel, SettingsScreen, settingsText, SwitchRow } from '@/components/settings';
import { useMe } from '@/hooks/use-me';

/**
 * 알림 설정. 서버에 답장 알림 설정(notifyReplies)은 있지만 바꾸는 API가 아직 없어 지금은 보기만 합니다.
 * 기기 알림 권한 안내는 푸시 알림(3단계)을 붙일 때 함께 넣습니다.
 */
export default function NotificationSettingsScreen() {
  const { me } = useMe();
  return (
    <SettingsScreen title="알림 설정">
      <SectionLabel>받을 알림</SectionLabel>
      <Card>
        <SwitchRow
          title="답장 알림"
          description="내 메모나 내 답장에 새 답장이 공개되면 알려요"
          value={me?.notifyReplies ?? true}
          disabled
        />
      </Card>
      <Text style={settingsText.small}>
        알림 설정을 바꾸는 기능은 준비 중이에요. 메모 검토 결과(보류·차단) 알림은 끌 수 없어요.
      </Text>
    </SettingsScreen>
  );
}
