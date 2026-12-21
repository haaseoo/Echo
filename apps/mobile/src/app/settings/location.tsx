import { MapPin } from 'lucide-react-native';
import { Linking, StyleSheet, Text, View } from 'react-native';

import {
  Card,
  CheckLine,
  PrimaryButton,
  Row,
  SectionLabel,
  SettingsScreen,
  settingsText,
} from '@/components/settings';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
import { useLocationPermission } from '@/hooks/use-location-permission';

export default function LocationSettingsScreen() {
  const permission = useLocationPermission();
  const status = !permission
    ? ''
    : permission.granted
      ? '앱을 사용하는 동안 허용'
      : permission.undetermined
        ? '아직 정하지 않음'
        : '허용 안 함';

  return (
    <SettingsScreen
      title="위치 권한"
      footer={
        <PrimaryButton label="설정에서 변경하기" onPress={() => void Linking.openSettings()} />
      }
    >
      <Card padded>
        <View style={styles.statusTop}>
          <Text style={settingsText.body}>현재 상태</Text>
          {permission?.granted && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>허용됨</Text>
            </View>
          )}
        </View>
        <Text style={settingsText.big}>{status}</Text>
      </Card>
      {permission?.precise !== null && permission?.precise !== undefined && (
        <Card>
          <Row
            icon={MapPin}
            title="정확한 위치"
            value={permission.precise ? '켜짐' : '꺼짐'}
            arrow={false}
          />
        </Card>
      )}
      <SectionLabel>위치를 이렇게 써요</SectionLabel>
      <View style={styles.lines}>
        <CheckLine>가까이 있는 메모만 열고 남길 수 있어요.</CheckLine>
        <CheckLine>위치는 근처인지 확인하는 데만 쓰고 저장하지 않아요.</CheckLine>
        <CheckLine>권한을 끄면 지도, 메모 작성, 아카이브를 쓸 수 없어요.</CheckLine>
      </View>
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  statusTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: {
    backgroundColor: Color.bg.brandWeak,
    borderRadius: Radius.full,
    paddingHorizontal: Space.x2_5,
    paddingVertical: Space.x1,
  },
  badgeText: { fontFamily: Fonts.semiBold, ...Typography.caption1, color: Color.fg.brand },
  lines: { gap: Space.x3 },
});
