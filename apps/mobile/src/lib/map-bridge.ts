import type { MapBounds } from '@/lib/grid-overlay';

/**
 * 앱과 지도 페이지(WebView) 사이의 약속입니다. 앱은 아래 스크립트로 지도를 조작하고,
 * 페이지는 parseMapMessage로 검사하는 메시지만 보냅니다.
 */

/** WebView 페이지의 출처입니다. 외부 라이브러리를 https로 불러오므로 https를 씁니다. */
export const MAP_BASE_URL = 'https://localhost';

export type Coordinates = { latitude: number; longitude: number };

export type MapMessage =
  | { type: 'ready' }
  | { type: 'error' }
  /** 메모 핀을 누름. 격자의 열·행 번호만 받습니다. */
  | { type: 'pin'; column: number; row: number }
  /** 물음표 핀을 누름. 앱이 넘긴 질문 목록의 순서만 받습니다. */
  | { type: 'question'; index: number }
  /** 지도를 움직임. 화면에 보이는 범위만 받으며 격자를 그리는 데에만 씁니다 (기기 밖으로 보내지 않음). */
  | ({ type: 'viewport' } & MapBounds);

function isLatitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 90;
}

function isLongitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 180;
}

export function parseMapMessage(data: string): MapMessage | null {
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
    if (
      message.type === 'question' &&
      'index' in message &&
      Number.isSafeInteger(message.index) &&
      (message.index as number) >= 0
    ) {
      return { type: 'question', index: message.index as number };
    }
    if (message.type === 'viewport') {
      const { south, west, north, east } = message as Record<string, unknown>;
      if (isLatitude(south) && isLatitude(north) && isLongitude(west) && isLongitude(east)) {
        return { type: 'viewport', south, west, north, east };
      }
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

/** 물음표 핀. 질문 글은 앱에서만 보여 주고, 페이지에는 위치와 답할 수 있는지만 넘깁니다. */
export type QuestionPin = Coordinates & { accessible: boolean };

export function setQuestionsScript(questions: readonly QuestionPin[]): string {
  const safe = questions
    .map(
      (question, index) =>
        [question.latitude, question.longitude, question.accessible === true, index] as const,
    )
    .filter(([latitude, longitude]) => Number.isFinite(latitude) && Number.isFinite(longitude));
  return `window.echoMap.setQuestions(${JSON.stringify(safe)}); true;`;
}
