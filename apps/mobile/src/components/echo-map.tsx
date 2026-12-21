import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { Color, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { GridOverlay, MapBounds } from '@/lib/grid-overlay';
import {
  MAP_BASE_URL,
  parseMapMessage,
  RECENTER_SCRIPT,
  setLocationScript,
  setGridScript,
  setPinsScript,
  setQuestionsScript,
  type Coordinates,
  type MemoPin,
  type QuestionPin,
} from '@/lib/map-bridge';
import { buildMapLibreMapHtml } from '@/lib/maplibre-map-html';

const source = { html: buildMapLibreMapHtml(), baseUrl: MAP_BASE_URL };

export type EchoMapHandle = { recenter: () => void };

type Props = {
  location: Coordinates | null;
  pins?: readonly MemoPin[];
  /** 물음표 핀 (운영자 질문) */
  questions?: readonly QuestionPin[];
  onQuestionPress?: (index: number) => void;
  /** 화면에 보이는 범위의 100m 격자와 내가 있는 칸 */
  grid?: GridOverlay | null;
  /** 지도를 움직이면 화면에 보이는 범위를 알려 줍니다. */
  onViewportChange?: (bounds: MapBounds) => void;
  onPinPress?: (cell: { column: number; row: number }) => void;
  ref?: Ref<EchoMapHandle>;
};

/** 지도 페이지 밖으로 이동하는 링크(지도 출처 표시 등)는 WebView가 아닌 외부 브라우저로 엽니다. */
function handleNavigation({ url, isTopFrame }: ShouldStartLoadRequest) {
  if (!isTopFrame || url === MAP_BASE_URL || url === `${MAP_BASE_URL}/`) return true;
  if (url.startsWith('about:')) return true;
  if (url.startsWith('https://')) void Linking.openURL(url);
  return false;
}

const NO_PINS: readonly MemoPin[] = [];
const NO_QUESTIONS: readonly QuestionPin[] = [];

export function EchoMap({
  location,
  pins = NO_PINS,
  questions = NO_QUESTIONS,
  onQuestionPress,
  grid = null,
  onPinPress,
  onViewportChange,
  ref,
}: Props) {
  const theme = useTheme();
  const webView = useRef<WebView<object>>(null);
  const [isReady, setIsReady] = useState(false);
  const [hasError, setHasError] = useState(false);
  // 값이 바뀌면 WebView를 새로 만들어 페이지를 다시 불러옵니다.
  const [loadCount, setLoadCount] = useState(0);

  const reload = () => {
    setIsReady(false);
    setHasError(false);
    setLoadCount((count) => count + 1);
  };

  useImperativeHandle(ref, () => ({
    recenter: () => webView.current?.injectJavaScript(RECENTER_SCRIPT),
  }));

  useEffect(() => {
    if (isReady) webView.current?.injectJavaScript(setLocationScript(location));
  }, [isReady, location]);

  useEffect(() => {
    if (isReady) webView.current?.injectJavaScript(setPinsScript(pins));
  }, [isReady, pins]);

  useEffect(() => {
    if (isReady) webView.current?.injectJavaScript(setQuestionsScript(questions));
  }, [isReady, questions]);

  useEffect(() => {
    if (isReady) webView.current?.injectJavaScript(setGridScript(grid));
  }, [isReady, grid]);

  const onMessage = ({ nativeEvent }: WebViewMessageEvent) => {
    const message = parseMapMessage(nativeEvent.data);
    if (message?.type === 'ready') setIsReady(true);
    if (message?.type === 'error') setHasError(true);
    if (message?.type === 'pin') onPinPress?.({ column: message.column, row: message.row });
    if (message?.type === 'question') onQuestionPress?.(message.index);
    if (message?.type === 'viewport') {
      const { south, west, north, east } = message;
      onViewportChange?.({ south, west, north, east });
    }
  };

  if (hasError) {
    return (
      <View style={[styles.notice, { backgroundColor: theme.surface }]}>
        <Text style={{ color: theme.text }}>지도를 불러오지 못했습니다.</Text>
        <Pressable accessibilityRole="button" onPress={reload} style={styles.retry}>
          <Text style={styles.retryLabel}>다시 시도</Text>
        </Pressable>
      </View>
    );
  }

  return (
    // 라이브러리 기본 제네릭(undefined)은 props를 never로 만들어 object를 명시합니다.
    <WebView<object>
      key={loadCount}
      ref={webView}
      source={source}
      style={styles.map}
      originWhitelist={['https://*', 'about:*']}
      onShouldStartLoadWithRequest={handleNavigation}
      onMessage={onMessage}
      onError={() => setHasError(true)}
      // 메모리 부족으로 페이지가 종료되면 빈 화면으로 남으므로 다시 불러옵니다.
      onContentProcessDidTerminate={reload}
      onRenderProcessGone={reload}
      // 내 위치는 앱에서만 받아 전달합니다. 페이지에는 위치 API를 열지 않습니다.
      geolocationEnabled={false}
      setSupportMultipleWindows={false}
      bounces={false}
      scrollEnabled={false}
      overScrollMode="never"
      textZoom={100}
    />
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  notice: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.x2,
    padding: Space.x6,
  },
  retry: {
    backgroundColor: Color.bg.brandSolid,
    borderRadius: Radius.r2,
    paddingHorizontal: Space.x4,
    paddingVertical: Space.x2,
  },
  retryLabel: { color: '#FFFFFF', fontWeight: '600' },
});
