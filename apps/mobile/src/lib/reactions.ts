import type { ReactionKind, ReactionSummary } from '@echo/shared';

/** 화면에 보여 줄 반응 이름. 아이콘은 Lucide의 heart-handshake, paw-print, rose입니다. */
export const REACTION_LABELS: Record<ReactionKind, string> = {
  hug_heart: '허그하트',
  paw: '발바닥',
  rose: '장미',
};

/**
 * 반응 버튼을 눌렀을 때 보낼 값과, 서버 응답 전 화면에 먼저 보여 줄 요약.
 * 반응은 종류마다 따로 켜고 끄며, 세 종류를 함께 남길 수 있습니다.
 */
export function toggleReaction(
  summary: ReactionSummary,
  pressed: ReactionKind,
): { active: boolean; optimistic: ReactionSummary } {
  const active = !summary.mine.includes(pressed);
  const counts = { ...summary.counts };
  counts[pressed] = Math.max(0, counts[pressed] + (active ? 1 : -1));
  const mine = active
    ? [...summary.mine, pressed]
    : summary.mine.filter((kind) => kind !== pressed);
  return { active, optimistic: { counts, mine } };
}
