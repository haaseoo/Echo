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

/** 반응 아이콘 모션의 한 단계. 이전 단계 값에서 이 값까지 duration(ms) 동안 움직입니다. */
export type MotionStep = {
  scale: number;
  /** 도(deg) */
  rotate: number;
  /** 위로 음수(px) */
  translateY: number;
  duration: number;
};

const step = (duration: number, scale = 1, rotate = 0, translateY = 0): MotionStep => ({
  scale,
  rotate,
  translateY,
  duration,
});

/**
 * 반응을 남길 때 아이콘 모션. 종류마다 성격이 다르고, 모두 제자리(크기 1, 회전 0)로 끝납니다.
 * - 허그하트: 두 번 두근거림
 * - 발바닥: 살짝 들었다가 꾹 찍음
 * - 장미: 좌우로 흔들리며 피어남
 * 기기의 '동작 줄이기'가 켜져 있으면 모션 없이 색만 바뀝니다.
 */
export const REACTION_MOTIONS: Record<ReactionKind, readonly MotionStep[]> = {
  hug_heart: [step(120, 1.3), step(100, 0.92), step(100, 1.15), step(130)],
  paw: [step(110, 1.1, -14, -4), step(90, 0.9, 0, 1), step(150)],
  rose: [step(120, 1.15, 14), step(120, 1.05, -10), step(110, 1, 5), step(110)],
};
