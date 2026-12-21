import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';

import { Card, SettingsScreen, settingsText } from '@/components/settings';
import { POLICY_DOCS } from '@/lib/policy-docs';

/** 약관·방침 문서 보기. 확정된 문구가 아직 없어 준비 중 안내만 보여 줍니다. */
export default function PolicyScreen() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const policy = POLICY_DOCS.find((item) => item.id === doc) ?? POLICY_DOCS[0];
  return (
    <SettingsScreen title={policy.title}>
      <Card padded>
        <Text style={settingsText.body}>{policy.title} 문구는 확정되면 이곳에 올려 둘게요.</Text>
      </Card>
    </SettingsScreen>
  );
}
