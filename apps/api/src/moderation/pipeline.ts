import type { ModerationCategory, ModerationVerdict } from '@echo/shared';

import type { AiModerator, AiReviewInput } from './gemini';
import { checkRules } from './rules';

export type ModerationOutcome = {
  verdict: ModerationVerdict;
  categories: ModerationCategory[];
  stage: 'rule' | 'ai' | 'error' | 'dev_skip';
  model: string | null;
};

/**
 * 규칙 필터 → AI 판정 순서로 검토합니다.
 * AI가 없거나(키 미설정) 오류·형식 오류·시간 초과가 나면 보류합니다. 자동 공개하지 않습니다.
 *
 * 예외: devAutoPublish가 켜져 있고 AI 키가 없으면 규칙 필터만 통과한 글을 공개합니다(개발 전용).
 * 키가 있으면 무시하고 AI 판정을 합니다. 운영 환경에서는 env 검증이 이 값을 켜지 못하게 막습니다.
 */
export function createModerationPipeline(
  ai: AiModerator | null,
  options: { devAutoPublish?: boolean } = {},
) {
  return async (input: AiReviewInput): Promise<ModerationOutcome> => {
    const rule = checkRules(input.text);
    if (rule) return { ...rule, stage: 'rule', model: null };

    if (!ai && options.devAutoPublish) {
      return { verdict: 'publish', categories: [], stage: 'dev_skip', model: null };
    }
    if (!ai) return { verdict: 'hold', categories: [], stage: 'error', model: null };
    try {
      const review = await ai.review(input);
      return { ...review, stage: 'ai', model: ai.model };
    } catch {
      return { verdict: 'hold', categories: [], stage: 'error', model: ai.model };
    }
  };
}

export type ModerationPipeline = ReturnType<typeof createModerationPipeline>;
