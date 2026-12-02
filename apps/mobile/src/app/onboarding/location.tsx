import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { PermissionIntro } from '@/components/onboarding';
import { Color, Space } from '@/constants/theme';

/** 시작하기 - 위치 권한 안내. 시스템 팝업 전에 이유를 먼저 보여 줍니다. */
export default function LocationPermissionScreen() {
  const router = useRouter();
  // 시작하기는 여기서 끝납니다. 알림 권한은 첫 메모를 게시한 뒤에 묻습니다 (notification-ask).
  // 시작하기 전체를 닫고 지도로 돌아갑니다. 닫을 화면이 없으면(앱을 막 켠 경우 등) 지도로 바꿉니다.
  const next = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const allow = async () => {
    await Location.requestForegroundPermissionsAsync();
    next();
  };

  return (
    <PermissionIntro
      art={<GridArt />}
      title={'지금 있는 곳의\n메모만 보여요'}
      description={'정확한 위치는 저장하지 않아요.\n근처에 있는지만 확인해요.'}
      actionLabel="위치 허용하기"
      onAction={() => void allow()}
      onLater={next}
    />
  );
}

/** 9칸 중 가운데(내 칸)만 그린, 네 모서리에 괄호 (피그마 「100m 칸 그림」) */
function GridArt() {
  return (
    <View style={styles.art} accessible={false}>
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
      <View style={styles.grid}>
        {Array.from({ length: 9 }, (_, index) =>
          index === 4 ? (
            <View key={index} style={[styles.cell, styles.mine]}>
              <MapPin size={22} color="#FFFFFF" strokeWidth={2} />
            </View>
          ) : (
            <View key={index} style={styles.cell} />
          ),
        )}
      </View>
    </View>
  );
}

const CORNER = { width: 44, height: 44, borderColor: '#B5B5B5', position: 'absolute' } as const;

const styles = StyleSheet.create({
  art: { width: 232, height: 232, alignItems: 'center', justifyContent: 'center' },
  corner: CORNER,
  topLeft: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 16 },
  topRight: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 16 },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 16,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 16,
  },
  grid: { width: 153, flexDirection: 'row', flexWrap: 'wrap', gap: Space.x1_5 },
  cell: { width: 47, height: 47, borderRadius: 10, backgroundColor: Color.stroke.neutral },
  mine: { backgroundColor: Color.bg.brandSolid, alignItems: 'center', justifyContent: 'center' },
});
