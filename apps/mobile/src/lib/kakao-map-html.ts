import { Colors } from '@/constants/theme';

/**
 * WebView 페이지의 출처입니다. 카카오 콘솔의 JavaScript SDK 도메인에 같은 값을 등록해야 합니다.
 * 카카오 SDK가 페이지의 프로토콜을 따르므로 https를 사용합니다.
 */
export const KAKAO_MAP_BASE_URL = 'https://localhost';

export type Coordinates = { latitude: number; longitude: number };

/** 위치를 받기 전이나 권한이 없을 때 보여 줄 지도 중심(서울시청)입니다. */
const DEFAULT_CENTER: Coordinates = { latitude: 37.5665, longitude: 126.978 };
/** 카카오 지도 레벨 3은 축척 50m로, 100m 격자를 구분해 볼 수 있습니다. */
const DEFAULT_LEVEL = 3;

export type KakaoMapMessage = { type: 'ready' } | { type: 'error' };

export function parseKakaoMapMessage(data: string): KakaoMapMessage | null {
  try {
    const message: unknown = JSON.parse(data);
    if (typeof message !== 'object' || message === null || !('type' in message)) return null;
    return message.type === 'ready' || message.type === 'error' ? { type: message.type } : null;
  } catch {
    return null;
  }
}

/** 페이지에 내 위치를 전달하는 스크립트입니다. 값이 없으면 내 위치 표시를 지웁니다. */
export function setLocationScript(location: Coordinates | null): string {
  if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
    return 'window.echoMap.clearLocation(); true;';
  }
  return `window.echoMap.setLocation(${location.latitude}, ${location.longitude}); true;`;
}

export const RECENTER_SCRIPT = 'window.echoMap.recenter(); true;';

/**
 * 지도 페이지를 만듭니다. 내 위치는 앱에서 주입하며 이 페이지는 지도 표시에만 사용합니다.
 * 페이지에서 Echo 서버로 요청을 보내지 않습니다.
 */
export function buildKakaoMapHtml(appKey: string): string {
  const sdkUrl = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html, body, #map { margin: 0; width: 100%; height: 100%; }
  .my-location {
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    border: 3px solid #fff;
    border-radius: 50%;
    background: ${Colors.brand};
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
  }
</style>
</head>
<body>
<div id="map"></div>
<script>
  function post(type) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: type }));
  }
</script>
<script src="${sdkUrl}" onerror="post('error')"></script>
<script>
  (function () {
    if (!window.kakao || !window.kakao.maps) return;

    kakao.maps.load(function () {
      var map = new kakao.maps.Map(document.getElementById('map'), {
        center: new kakao.maps.LatLng(${DEFAULT_CENTER.latitude}, ${DEFAULT_CENTER.longitude}),
        level: ${DEFAULT_LEVEL},
      });
      var content = document.createElement('div');
      content.className = 'my-location';
      var marker = new kakao.maps.CustomOverlay({ content: content, zIndex: 1 });
      var current = null;
      // 내 위치를 따라갑니다. 지도를 드래그하면 멈추고 recenter로 다시 시작합니다.
      var following = true;

      kakao.maps.event.addListener(map, 'dragstart', function () {
        following = false;
      });

      window.echoMap = {
        setLocation: function (latitude, longitude) {
          var isFirst = current === null;
          current = new kakao.maps.LatLng(latitude, longitude);
          marker.setPosition(current);
          if (isFirst) {
            marker.setMap(map);
            map.setCenter(current);
          } else if (following) {
            map.panTo(current);
          }
        },
        clearLocation: function () {
          current = null;
          following = true;
          marker.setMap(null);
        },
        recenter: function () {
          following = true;
          if (current) map.panTo(current);
        },
      };
      post('ready');
    });
  })();
</script>
</body>
</html>`;
}
