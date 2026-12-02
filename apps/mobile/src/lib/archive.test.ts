import type { ArchiveItem } from '@echo/shared';
import { describe, expect, it } from 'vitest';

import {
  dayTitle,
  footerLabel,
  groupBy,
  itemsInPlace,
  monthTitle,
  remainingLabel,
  summarizeRegions,
} from './archive';

const item = (overrides: Partial<ArchiveItem>): ArchiveItem => ({
  id: 'a',
  kind: 'own',
  memoId: null,
  body: '본문',
  placeName: '중구',
  region: 'seoul',
  date: '2026-11-14',
  status: 'ended',
  expiresAt: null,
  replyCount: null,
  reactionCount: null,
  authorNickname: null,
  mine: true,
  editInReview: false,
  ...overrides,
});

// 2026-11-14 오후 3시 (한국 시간)
const NOW = new Date('2026-11-14T06:00:00.000Z');

describe('아카이브 화면 계산', () => {
  it('오늘은 "오늘", 어제는 "어제", 나머지는 "11월 12일"로 묶는다', () => {
    expect(dayTitle('2026-11-14', NOW)).toBe('오늘');
    expect(dayTitle('2026-11-13', NOW)).toBe('어제');
    expect(dayTitle('2026-11-12', NOW)).toBe('11월 12일');
  });

  it('스크랩은 달로 묶고, 다른 해는 연도를 붙인다', () => {
    expect(monthTitle('2026-11-03', NOW)).toBe('11월');
    expect(monthTitle('2025-12-03', NOW)).toBe('2025년 12월');
  });

  it('순서를 유지한 채 이어지는 항목끼리 묶는다', () => {
    const sections = groupBy(['a1', 'a2', 'b1'], (value) => value[0]!);
    expect(sections).toEqual([
      { title: 'a', data: ['a1', 'a2'] },
      { title: 'b', data: ['b1'] },
    ]);
  });

  it('남은 공개 시간을 시간 또는 분으로 보여 준다', () => {
    expect(remainingLabel('2026-11-15T03:00:00.000Z', NOW)).toBe('21시간 남음');
    expect(remainingLabel('2026-11-14T06:35:00.000Z', NOW)).toBe('35분 남음');
    expect(remainingLabel('2026-11-14T05:00:00.000Z', NOW)).toBe('곧 종료');
  });

  it('카드 아래 줄: 상태와 종류에 맞는 문구', () => {
    expect(footerLabel(item({ status: 'live', replyCount: 2, reactionCount: 5 }), NOW)).toBe(
      '답장 2 · 반응 5',
    );
    expect(
      footerLabel(
        item({ status: 'live', replyCount: 1, reactionCount: 0, editInReview: true }),
        NOW,
      ),
    ).toBe('고친 내용 확인 중 · 답장 1 · 반응 0');
    expect(footerLabel(item({ status: 'review' }), NOW)).toBe('공개 전 확인 중이에요');
    expect(footerLabel(item({ status: 'ended' }), NOW)).toBe('나에게만 보여요');
    expect(
      footerLabel(
        item({ kind: 'scrap', mine: false, authorNickname: '조용한 고래', date: '2026-11-10' }),
        NOW,
      ),
    ).toBe('조용한 고래 · 11월 10일');
    expect(footerLabel(item({ kind: 'scrap', mine: true, date: '2026-11-12' }), NOW)).toBe(
      '내 메모 · 11월 12일',
    );
    expect(footerLabel(item({ kind: 'scrap', mine: true, date: '2026-11-14' }), NOW)).toBe(
      '내 메모 · 오늘',
    );
  });

  it('지도에서 고른 장소의 메모만 고르고, 검토 중과 다른 시·도의 같은 이름은 뺀다', () => {
    const items = [
      item({ id: '1', placeName: '중구' }),
      item({ id: '2', placeName: '마포구' }),
      item({ id: '3', placeName: '중구', status: 'review' }),
      item({ id: '4', region: 'busan', placeName: '중구' }),
      item({ id: '5', placeName: null }),
    ];
    expect(itemsInPlace(items, 'seoul', '중구').map((x) => x.id)).toEqual(['1']);
    expect(itemsInPlace(items, 'seoul', '알 수 없는 곳').map((x) => x.id)).toEqual(['5']);
  });

  it('전국 지도용으로 시·도와 구별로 세고, 검토 중은 뺀다', () => {
    const regions = summarizeRegions([
      item({ id: '1', placeName: '중구', date: '2026-11-13' }),
      item({ id: '2', placeName: '마포구', date: '2026-11-11' }),
      item({ id: '3', placeName: '중구', date: '2026-11-10' }),
      item({ id: '4', status: 'review' }),
      item({ id: '5', region: 'busan', placeName: '해운대구' }),
      item({ id: '6', region: null, placeName: null }),
    ]);
    expect(regions).toEqual([
      {
        region: 'seoul',
        count: 3,
        districts: [
          { name: '중구', count: 2, lastAt: '2026-11-13' },
          { name: '마포구', count: 1, lastAt: '2026-11-11' },
        ],
      },
      {
        region: 'busan',
        count: 1,
        districts: [{ name: '해운대구', count: 1, lastAt: '2026-11-14' }],
      },
    ]);
  });
});
