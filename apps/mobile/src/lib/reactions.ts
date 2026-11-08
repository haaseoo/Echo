import type { ReactionKind, ReactionSummary } from '@echo/shared';

/** 화면에 보여 줄 반응 이름. 아이콘은 Lucide의 heart-handshake, paw-print, rose입니다. */
export const REACTION_LABELS: Record<ReactionKind, string> = {
  hug_heart: '허그하트',
  paw: '발바닥',
  rose: '장미',
};

/**
 * 반응 버튼을 눌렀을 때 보낼 값과, 서버 응답 전 화면에 먼저 보여 줄 요약.
 * 같은 반응을 다시 누르면 취소, 다른 반응을 누르면 교체합니다 (한 사람당 1개).
 */
export function toggleReaction(
  summary: ReactionSummary,
  pressed: ReactionKind,
): { next: ReactionKind | null; optimistic: ReactionSummary } {
  const next = summary.mine === pressed ? null : pressed;
  const counts = { ...summary.counts };
  if (summary.mine) counts[summary.mine] = Math.max(0, counts[summary.mine] - 1);
  if (next) counts[next] += 1;
  return { next, optimistic: { counts, mine: next } };
}
