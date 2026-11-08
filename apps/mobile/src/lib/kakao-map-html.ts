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

export type KakaoMapMessage =
  | { type: 'ready' }
  | { type: 'error' }
  /** 메모 핀을 누름. 격자의 열·행 번호만 받습니다. */
  | { type: 'pin'; column: number; row: number };

export function parseKakaoMapMessage(data: string): KakaoMapMessage | null {
  try {
    const message: unknown = JSON.parse(data);
    if (typeof message !== 'object' || message === null || !('type' in message)) return null;
    if (message.type === 'ready' || message.type === 'error') return { type: message.type };
    if (
      message.type === 'pin' &&
      'column' in message &&
      'row' in message &&
      Number.isSafeInteger(message.column) &&
      Number.isSafeInteger(message.row)
    ) {
      return { type: 'pin', column: message.column as number, row: message.row as number };
    }
    return null;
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

/** 지도에 표시할 메모 핀. 격자 중심점과 개수만 받습니다. */
export type MemoPin = Coordinates & {
  count: number;
  accessible: boolean;
  /** 내가 게시 중인 메모. 검토가 끝나기 전이라 나에게만 보입니다. */
  pending?: boolean;
  /** 핀을 눌렀을 때 앱에 알려 줄 격자 열·행 */
  column: number;
  row: number;
};

/**
 * 주변 메모 핀을 바꾸는 스크립트입니다. 페이지에 문자열을 넣지 않고,
 * 검사한 숫자와 불리언만 JSON으로 넘겨 스크립트 주입을 막습니다.
 */
export function setPinsScript(pins: readonly MemoPin[]): string {
  const safe = pins
    .filter(
      (pin) =>
        Number.isFinite(pin.latitude) &&
        Number.isFinite(pin.longitude) &&
        Number.isInteger(pin.count) &&
        pin.count > 0 &&
        Number.isSafeInteger(pin.column) &&
        Number.isSafeInteger(pin.row),
    )
    .map((pin) => [
      pin.latitude,
      pin.longitude,
      pin.count,
      pin.accessible === true,
      pin.pending === true,
      pin.column,
      pin.row,
    ]);
  return `window.echoMap.setPins(${JSON.stringify(safe)}); true;`;
}

/** 격자 표시 스크립트입니다. 숫자만 넘깁니다. null이면 격자를 지웁니다. */
export function setGridScript(
  grid: { lines: readonly (readonly number[])[]; cell: readonly (readonly number[])[] } | null,
): string {
  if (!grid) return 'window.echoMap.setGrid(null); true;';
  const finite = (values: readonly number[]) => values.every((value) => Number.isFinite(value));
  const lines = grid.lines.filter((line) => line.length === 4 && finite(line));
  const cell = grid.cell.filter((corner) => corner.length === 2 && finite(corner));
  return `window.echoMap.setGrid(${JSON.stringify({ lines, cell: cell.length === 4 ? cell : [] })}); true;`;
}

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
  .memo-pin {
    box-sizing: border-box;
    min-width: 28px;
    height: 28px;
    padding: 0 8px;
    border: 2px solid #fff;
    border-radius: 14px;
    background: #8a8a8a;
    color: #fff;
    font: 600 13px/24px -apple-system, sans-serif;
    text-align: center;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
  }
  .memo-pin.open { background: ${Colors.brand}; }
  .memo-pin.pending { background: #fff; color: ${Colors.brand}; border-color: ${Colors.brand}; border-style: dashed; }
</style>
</head>
<body>
<div id="map"></div>
<script>
  function post(type, extra) {
    var message = { type: type };
    if (extra) { message.column = extra.column; message.row = extra.row; }
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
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
      var pins = [];
      var gridLines = [];
      var gridCell = null;
      // 너무 축소하면 100m 격자선이 촘촘해져 지도를 가리므로 숨깁니다 (레벨 6 이상).
      var GRID_MAX_LEVEL = 5;

      function showGrid() {
        var visible = map.getLevel() <= GRID_MAX_LEVEL;
        gridLines.forEach(function (line) { line.setMap(visible ? map : null); });
        if (gridCell) gridCell.setMap(visible ? map : null);
      }
      kakao.maps.event.addListener(map, 'zoom_changed', showGrid);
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
        // 같은 격자의 메모는 격자 중심점 한 곳에 개수로 표시합니다. 내가 있는 격자만 강조합니다.
        setPins: function (items) {
          pins.forEach(function (pin) { pin.setMap(null); });
          pins = items.map(function (item) {
            var content = document.createElement('div');
            if (!item[4]) {
              content.addEventListener('click', function () {
                post('pin', { column: item[5], row: item[6] });
              });
            }
            content.className = item[4] ? 'memo-pin pending' : item[3] ? 'memo-pin open' : 'memo-pin';
            content.textContent = item[4] ? '게시 중' : String(item[2]);
            var overlay = new kakao.maps.CustomOverlay({
              position: new kakao.maps.LatLng(item[0], item[1]),
              content: content,
              zIndex: item[4] ? 3 : 2,
              clickable: true,
            });
            overlay.setMap(map);
            return overlay;
          });
        },
        setGrid: function (grid) {
          gridLines.forEach(function (line) { line.setMap(null); });
          if (gridCell) gridCell.setMap(null);
          gridLines = [];
          gridCell = null;
          if (!grid) return;
          gridLines = grid.lines.map(function (line) {
            return new kakao.maps.Polyline({
              path: [new kakao.maps.LatLng(line[0], line[1]), new kakao.maps.LatLng(line[2], line[3])],
              strokeWeight: 1,
              strokeColor: '#000000',
              strokeOpacity: 0.12,
            });
          });
          if (grid.cell.length === 4) {
            gridCell = new kakao.maps.Polygon({
              path: grid.cell.map(function (corner) { return new kakao.maps.LatLng(corner[0], corner[1]); }),
              strokeWeight: 2,
              strokeColor: '${Colors.brand}',
              strokeOpacity: 0.8,
              fillColor: '${Colors.brand}',
              fillOpacity: 0.1,
            });
          }
          showGrid();
        },
      };
      post('ready');
    });
  })();
</script>
</body>
</html>`;
}
