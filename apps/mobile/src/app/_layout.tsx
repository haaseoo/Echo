import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import pretendardRegular from '@/assets/fonts/Pretendard-Regular.otf';
import pretendardSemiBold from '@/assets/fonts/Pretendard-SemiBold.otf';
import { Color, Fonts } from '@/constants/theme';
import { sessionStore } from '@/lib/session';
import { secureSessionStorage } from '@/lib/session-storage';

// 하단 탭 묶음을 기본으로 열고, 메모 작성, 장소의 메모 목록, 메모 상세는 탭이 아닌 모달로 띄웁니다.
// anchor: 모달(시작하기 등)을 바로 열어도 그 아래에 탭 묶음이 항상 깔리게 합니다. 없으면 모달이 첫 화면이 되어 닫을 곳이 없습니다.
/** 지도 위 시트(칸 메모, 물음표 핀)의 높이: 처음엔 화면 4/7, 끌어 올리면 전체 */
const MAP_SHEET_DETENTS = [4 / 7, 1];

export const unstable_settings = { anchor: '(tabs)' };

// 앱을 켤 때 기기에 저장된 로그인 세션을 한 번 불러옵니다. 끝날 때까지 로그인 화면 판단은 미룹니다.
void sessionStore.connect(secureSessionStorage);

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
    // 아카이브 전국 지도의 확대·이동 제스처에 필요합니다.
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
          <Stack.Screen name="submission-result" options={{ presentation: 'modal' }} />
          <Stack.Screen
            name="notification-ask"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: 'fitToContents',
              sheetGrabberVisible: true,
              sheetCornerRadius: 38,
              // 칸 메모·물음표 핀 시트와 같은 Liquid Glass 바탕
              contentStyle: { backgroundColor: Color.bg.sheetGlass },
            }}
          />
          {/* 링크 확인: 답장 알림 시트와 같은 모양 */}
          <Stack.Screen
            name="link"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: 'fitToContents',
              sheetGrabberVisible: true,
              sheetCornerRadius: 38,
              contentStyle: { backgroundColor: Color.bg.sheetGlass },
            }}
          />
          {/* 이 칸의 메모: 화면 4/7을 가리는 시트, 끌어 올리면 크게 (피그마 「이 칸의 메모 (v2)」). 절반보다 조금 높게 (2026-12-02) */}
          <Stack.Screen
            name="cell"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: MAP_SHEET_DETENTS,
              sheetGrabberVisible: true,
              sheetCornerRadius: 38,
              sheetExpandsWhenScrolledToEdge: true,
              contentStyle: { backgroundColor: Color.bg.sheetGlass },
            }}
          />
          {/* 물음표 핀 시트: 처음엔 4/7로 열고, 화면이 답 3개 + 답하기 버튼이 다 보이는 높이로 맞춤(question.tsx). 끌어 올리면 답을 모두 봄 */}
          <Stack.Screen
            name="question"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: MAP_SHEET_DETENTS,
              sheetExpandsWhenScrolledToEdge: true,
              sheetGrabberVisible: true,
              sheetCornerRadius: 38,
              contentStyle: { backgroundColor: Color.bg.sheetGlass },
            }}
          />
          <Stack.Screen name="memo" options={{ presentation: 'modal' }} />
          <Stack.Screen name="memo-edit" options={{ presentation: 'modal' }} />
          <Stack.Screen
            name="onboarding"
            options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
          />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
