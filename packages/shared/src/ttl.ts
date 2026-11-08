import { DISPLAY_TIME_ZONE, TTL_BASE_HOURS, TTL_EXTEND_HOURS, TTL_MAX_HOURS } from './constants';

const HOUR_MS = 60 * 60 * 1000;

/** 원본 메모가 승인되어 처음 공개된 시각부터 24시간 뒤 만료됩니다. */
export function initialExpiry(publishedAt: Date): Date {
  return new Date(publishedAt.getTime() + TTL_BASE_HOURS * HOUR_MS);
}

/** 원본 최초 공개 시각 기준 최대 만료 시각 */
export function maxExpiry(publishedAt: Date): Date {
  return new Date(publishedAt.getTime() + TTL_MAX_HOURS * HOUR_MS);
}

export function isExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

/**
 * 답장이 공개될 때의 새 만료 시각입니다.
 * expires_at = min(기존 expires_at + 3시간, 원본 published_at + 72시간)
 *
 * 이미 만료된 스레드는 되살리지 않으므로 null을 반환합니다. 호출하는 쪽은 null이면 답장을 거절합니다.
 * 보류·차단된 답장과 중복 요청에는 이 함수를 호출하지 않습니다.
 */
export function extendedExpiry(
  current: { publishedAt: Date; expiresAt: Date },
  now: Date,
): Date | null {
  if (isExpired(current.expiresAt, now)) return null;
  const extended = current.expiresAt.getTime() + TTL_EXTEND_HOURS * HOUR_MS;
  return new Date(Math.min(extended, maxExpiry(current.publishedAt).getTime()));
}

/**
 * 공개 응답에 넣는 만료 시각입니다. 정확한 값은 공개 시각을 역산할 수 있으므로 시 단위로 내림합니다.
 * 접근 차단은 항상 DB의 정확한 만료 시각으로 판단합니다.
 */
export function publicExpiry(expiresAt: Date): Date {
  return new Date(Math.floor(expiresAt.getTime() / HOUR_MS) * HOUR_MS);
}

// 앱(Hermes)도 이 패키지를 불러오므로, 모듈을 불러올 때가 아니라 처음 사용할 때 만듭니다.
let dateFormatter: Intl.DateTimeFormat | undefined;

/** 공개되는 작성 시각은 날짜만 표기합니다. 한국 시간 기준 `YYYY-MM-DD`를 반환합니다. 서버에서 사용합니다. */
export function displayDate(date: Date): string {
  dateFormatter ??= new Intl.DateTimeFormat('en-CA', {
    timeZone: DISPLAY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return dateFormatter.format(date);
}
