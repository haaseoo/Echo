import type { RegionId } from '@/lib/korea-map';

/**
 * 아카이브 전국 지도에 쓰는 시·도별 내 메모 요약입니다.
 *
 * 서버에는 아직 내 메모를 지역별로 모아 주는 기능이 없습니다(보관함 미구현).
 * 붙일 때는 서버가 내 메모의 격자 ID만 내려 주고, 기기에서 격자 중심점이 어느 시·도·시군구에
 * 속하는지 계산하는 방식을 검토합니다 (서버에 지역 경계를 두지 않아도 됨).
 */
export type DistrictSummary = { name: string; count: number; lastAt: string };
export type RegionSummary = {
  region: RegionId;
  count: number;
  districts: DistrictSummary[];
};

/** 개발 빌드에서만 쓰는 예시 데이터입니다. 피그마 시안 8과 같은 값입니다. */
export const SAMPLE_REGIONS: readonly RegionSummary[] = [
  {
    region: 'gyeonggi',
    count: 12,
    districts: [
      { name: '성남시', count: 7, lastAt: '2026-11-12' },
      { name: '수원시', count: 5, lastAt: '2026-11-10' },
    ],
  },
  {
    region: 'seoul',
    count: 8,
    districts: [
      { name: '중구', count: 5, lastAt: '2026-11-13' },
      { name: '마포구', count: 3, lastAt: '2026-11-11' },
    ],
  },
  {
    region: 'busan',
    count: 6,
    districts: [
      { name: '해운대구', count: 4, lastAt: '2026-11-08' },
      { name: '수영구', count: 2, lastAt: '2026-11-07' },
    ],
  },
  {
    region: 'gangwon',
    count: 2,
    districts: [{ name: '강릉시', count: 2, lastAt: '2026-11-03' }],
  },
];

/** '2026-11-08' → '11월 8일' */
export function shortDate(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  if (!month || !day) return '';
  return `${month}월 ${day}일`;
}
