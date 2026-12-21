import { displayDate, type ArchiveItem, type ArchiveRegion } from '@echo/shared';

import { dayLabel } from './dates';

/**
 * 아카이브 화면의 계산 (피그마 「아카이브 - 내 메모 · 목록」, 「아카이브 - 스크랩」).
 * 화면과 떼어 두어 테스트합니다.
 */

export type DistrictSummary = { name: string; count: number; lastAt: string };
export type RegionSummary = {
  region: ArchiveRegion;
  count: number;
  /** 메모가 많은 순 */
  districts: DistrictSummary[];
};

/** 내 메모 목록의 날짜 묶음 제목: "오늘", "어제", 그 밖에는 "11월 12일" */
export function dayTitle(date: string, now: Date): string {
  return dayLabel(date, now);
}

/** 스크랩 목록의 달 묶음 제목: 올해면 "11월", 아니면 "2025년 11월" */
export function monthTitle(date: string, now: Date): string {
  const [year, month] = date.split('-').map(Number);
  if (!year || !month) return '';
  return year === Number(displayDate(now).slice(0, 4)) ? `${month}월` : `${year}년 ${month}월`;
}

/** 목록을 순서를 유지한 채 제목별로 묶습니다. */
export function groupBy<T>(items: readonly T[], titleOf: (item: T) => string) {
  const sections: { title: string; data: T[] }[] = [];
  for (const item of items) {
    const title = titleOf(item);
    const last = sections.at(-1);
    if (last?.title === title) last.data.push(item);
    else sections.push({ title, data: [item] });
  }
  return sections;
}

/** 공개 중인 메모의 남은 시간: "21시간 남음", 1시간 안이면 "35분 남음" */
export function remainingLabel(expiresAt: string, now: Date): string {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (!(ms > 0)) return '곧 종료';
  const minutes = Math.ceil(ms / 60_000);
  return minutes < 60 ? `${minutes}분 남음` : `${Math.floor(minutes / 60)}시간 남음`;
}

/** 카드 아래 한 줄 */
export function footerLabel(item: ArchiveItem, now: Date): string {
  if (item.kind === 'scrap') {
    const who = item.mine ? '내 메모' : (item.authorNickname ?? '익명');
    return `${who} · ${dayLabel(item.date, now)}`;
  }
  if (item.status === 'review') return '공개 전 확인 중이에요';
  if (item.status === 'ended') return '나에게만 보여요';
  const counts = `답장 ${item.replyCount ?? 0} · 반응 ${item.reactionCount ?? 0}`;
  // 수정본이 검토 중이면 확인이 끝날 때까지 원래 내용이 공개되고, 카드에도 원래 내용이 보입니다.
  return item.editInReview ? `고친 내용 확인 중 · ${counts}` : counts;
}

/** 전국 지도에서 장소를 묶는 이름. 장소를 찾지 못한 메모는 한데 모읍니다. */
export function placeLabel(item: ArchiveItem): string {
  return item.placeName ?? '알 수 없는 곳';
}

/** 전국 지도에서 고른 장소의 메모 (지도와 같은 기준: 검토 중 제외), 순서는 그대로 */
export function itemsInPlace(
  items: readonly ArchiveItem[],
  region: ArchiveRegion,
  place: string,
): ArchiveItem[] {
  return items.filter(
    (item) => item.status !== 'review' && item.region === region && placeLabel(item) === place,
  );
}

/** 전국 지도용: 공개된 내 메모를 시·도별, 시·군·구별로 셉니다 (검토 중 제외). */
export function summarizeRegions(items: readonly ArchiveItem[]): RegionSummary[] {
  const regions = new Map<ArchiveRegion, Map<string, DistrictSummary>>();
  for (const item of items) {
    if (item.status === 'review' || !item.region) continue;
    const districts = regions.get(item.region) ?? new Map<string, DistrictSummary>();
    regions.set(item.region, districts);
    const name = placeLabel(item);
    const district = districts.get(name) ?? { name, count: 0, lastAt: item.date };
    district.count += 1;
    if (item.date > district.lastAt) district.lastAt = item.date;
    districts.set(name, district);
  }
  return [...regions].map(([region, districts]) => {
    const list = [...districts.values()].sort(
      (a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt),
    );
    return { region, count: list.reduce((sum, item) => sum + item.count, 0), districts: list };
  });
}
