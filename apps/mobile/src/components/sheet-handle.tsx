import { StyleSheet, View } from 'react-native';

/**
 * 아래로 밀어 닫을 수 있는 시트 맨 위의 손잡이 막대 (피그마 「손잡이」 36×5).
 * iOS 모달 시트는 시스템 손잡이를 그리지 않으므로 화면에서 직접 그립니다.
 */
export function SheetHandle() {
  return (
    <View style={styles.wrap} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.bar} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingTop: 8 },
  bar: { width: 36, height: 5, borderRadius: 3, backgroundColor: '#C7C7C7' },
});
