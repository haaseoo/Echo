import { SymbolView } from 'expo-symbols';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KakaoMap, type KakaoMapHandle } from '@/components/kakao-map';
import { ServerStatus } from '@/components/server-status';
import { Colors, Spacing } from '@/constants/theme';
import { useCurrentLocation } from '@/hooks/use-current-location';
import { useTheme } from '@/hooks/use-theme';

export default function MapScreen() {
  const theme = useTheme();
  const map = useRef<KakaoMapHandle>(null);
  const { status, location, retry } = useCurrentLocation();

  return (
    <View style={styles.container}>
      <KakaoMap ref={map} location={location} />

      <SafeAreaView edges={['top']} style={styles.overlay}>
        {__DEV__ && <ServerStatus />}
        {(status === 'denied' || status === 'unavailable') && (
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={[styles.banner, { backgroundColor: theme.surface }]}
          >
            <Text style={[styles.bannerText, { color: theme.text }]}>
              {status === 'denied'
                ? '주변 메모를 보려면 위치 권한이 필요합니다.'
                : '위치를 확인할 수 없습니다. 위치 서비스를 확인해 주세요.'}
            </Text>
            <Text style={styles.bannerAction}>설정</Text>
          </Pressable>
        )}
      </SafeAreaView>

      {location && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="내 위치로 이동"
          onPress={() => map.current?.recenter()}
          style={[styles.recenter, { backgroundColor: theme.background }]}
        >
          <SymbolView
            name={{ ios: 'location.fill', android: 'my_location' }}
            size={22}
            tintColor={Colors.brand}
          />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    gap: Spacing.two,
    padding: Spacing.three,
    pointerEvents: 'box-none',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 12,
    padding: Spacing.three,
  },
  bannerText: { flex: 1 },
  bannerAction: { color: Colors.brand, fontWeight: '600' },
  recenter: {
    position: 'absolute',
    right: Spacing.three,
    // iOS 탭 바가 지도 위에 떠 있으므로 그 위에 둡니다.
    bottom: 100,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
