import { describe, expect, it } from 'vitest';

import { countCharacters } from './text';
import { displayDate, extendedExpiry, initialExpiry, isExpired, publicExpiry } from './ttl';

const HOUR = 60 * 60 * 1000;
const publishedAt = new Date('2026-11-07T03:00:00.000Z');

describe('공개 시간', () => {
  it('최초 공개는 24시간이다', () => {
    expect(initialExpiry(publishedAt).getTime() - publishedAt.getTime()).toBe(24 * HOUR);
  });

  it('답장이 공개될 때마다 3시간 연장된다', () => {
    const expiresAt = initialExpiry(publishedAt);
    const next = extendedExpiry({ publishedAt, expiresAt }, publishedAt)!;
    expect(next.getTime() - expiresAt.getTime()).toBe(3 * HOUR);
  });

  it('연장해도 원본 공개 시각부터 72시간을 넘지 않는다', () => {
    let expiresAt = initialExpiry(publishedAt);
    for (let i = 0; i < 30; i += 1) {
      expiresAt = extendedExpiry({ publishedAt, expiresAt }, publishedAt)!;
    }
    expect(expiresAt.getTime() - publishedAt.getTime()).toBe(72 * HOUR);
  });

  it('70시간 시점의 연장은 72시간에서 멈춘다', () => {
    const expiresAt = new Date(publishedAt.getTime() + 70 * HOUR);
    const now = new Date(publishedAt.getTime() + 60 * HOUR);
    const next = extendedExpiry({ publishedAt, expiresAt }, now)!;
    expect(next.getTime() - publishedAt.getTime()).toBe(72 * HOUR);
  });

  it('만료 시각이 지나면 즉시 만료이고 답장으로 되살릴 수 없다', () => {
    const expiresAt = initialExpiry(publishedAt);
    expect(isExpired(expiresAt, new Date(expiresAt.getTime() - 1))).toBe(false);
    expect(isExpired(expiresAt, expiresAt)).toBe(true);
    expect(extendedExpiry({ publishedAt, expiresAt }, expiresAt)).toBeNull();
  });

  it('공개 응답의 만료 시각은 시 단위로 내림한다', () => {
    expect(publicExpiry(new Date('2026-11-08T03:42:17.123Z')).toISOString()).toBe(
      '2026-11-08T03:00:00.000Z',
    );
  });

  it('날짜는 한국 시간 기준으로 표시한다', () => {
    expect(displayDate(new Date('2026-11-07T15:30:00.000Z'))).toBe('2026-11-08');
    expect(displayDate(new Date('2026-11-07T14:59:00.000Z'))).toBe('2026-11-07');
  });
});

describe('글자 수', () => {
  it('공백을 포함하고 이모지는 1자로 센다', () => {
    expect(countCharacters('가 나')).toBe(3);
    expect(countCharacters('좋아요👍')).toBe(4);
  });
});
