import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';

import pretendardRegular from '@/assets/fonts/Pretendard-Regular.otf';
import pretendardSemiBold from '@/assets/fonts/Pretendard-SemiBold.otf';
import { Fonts } from '@/constants/theme';

// 하단 탭 묶음을 기본으로 열고, 메모 작성, 장소의 메모 목록, 메모 상세는 탭이 아닌 모달로 띄웁니다.
export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  const colorScheme = useColorScheme();
  // 네이티브에서는 fontWeight로 굵기를 고를 수 없어 굵기마다 이름을 따로 등록합니다.
  const [fontsLoaded, fontError] = useFonts({
    [Fonts.regular]: pretendardRegular,
    [Fonts.semiBold]: pretendardSemiBold,
  });

  // 글꼴을 불러오지 못해도 시스템 글꼴로 앱은 동작하게 합니다.
  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
        <Stack.Screen name="cell" options={{ presentation: 'modal' }} />
        <Stack.Screen name="memo" options={{ presentation: 'modal' }} />
        <Stack.Screen name="memo-edit" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="onboarding"
          options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
        />
      </Stack>
    </ThemeProvider>
  );
}
