import { displayDate } from '@echo/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

/** '2026-11-08' → '11월 8일' */
export function shortDate(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  if (!month || !day) return '';
  return `${month}월 ${day}일`;
}

/**
 * 게시물 날짜 표시: 오늘이면 "오늘", 어제면 "어제", 그 밖에는 "11월 8일".
 * date는 서버가 한국 시간 기준으로 준 'YYYY-MM-DD'입니다.
 */
export function dayLabel(date: string, now: Date): string {
  if (date === displayDate(now)) return '오늘';
  if (date === displayDate(new Date(now.getTime() - DAY_MS))) return '어제';
  return shortDate(date);
}
