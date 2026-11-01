import { pino, type DestinationStream, type Logger } from 'pino';

/**
 * 원본 좌표와 요청 본문이 로그에 남지 않게 합니다 (docs/product-baseline.md).
 * pino의 redact는 깊이를 지정해야 해서, 깊이와 무관하게 키를 제거하는 방식을 사용합니다.
 * 메시지 문자열은 검사할 수 없으므로 좌표를 메시지에 직접 넣으면 안 됩니다.
 */
const FORBIDDEN_LOG_KEYS = new Set(['lat', 'lng', 'lon', 'latitude', 'longitude', 'body']);

function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrub);
  if (value === null || typeof value !== 'object') return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !FORBIDDEN_LOG_KEYS.has(key.toLowerCase()))
      .map(([key, entry]) => [key, scrub(entry)]),
  );
}

export function createLogger(level: string, destination?: DestinationStream): Logger {
  return pino(
    {
      level,
      formatters: { log: (object) => scrub(object) as Record<string, unknown> },
    },
    destination,
  );
}
