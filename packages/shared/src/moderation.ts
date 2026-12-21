import { z } from 'zod';

/** 게시 전 콘텐츠 판정 4단계: 게시, 보류, 차단, 긴급차단 (docs/decisions/mvp-policies.md "콘텐츠 검토") */
export const moderationVerdictSchema = z.enum(['publish', 'hold', 'block', 'emergency_block']);

export type ModerationVerdict = z.infer<typeof moderationVerdictSchema>;
