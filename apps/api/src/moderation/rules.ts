import type { ModerationCategory } from '@echo/shared';

import { BANNED_WORDS } from './banned-words';

/**
 * 1차 규칙 필터 (docs/decisions/mvp-policies.md "콘텐츠 검토").
 * - 금칙어(욕설·비속어): 차단
 * 링크(URL)는 막지 않습니다. 앱이 열기 전에 주소를 보여 주고 확인받습니다 (2026-12-04).
 * 전화번호는 막지 않습니다 (가게 연락처 허용, 2026-12-02).
 * 걸리지 않으면 null을 반환하고 AI 판정으로 넘어갑니다.
 */
export type RuleResult = { verdict: 'block'; categories: ModerationCategory[] };

/** 금칙어 검사용 정규화: 소문자로 바꾸고 공백·문장부호를 없애 "시 발", "시.발" 같은 우회를 잡습니다. */
function normalizeForWords(text: string) {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

export function checkRules(text: string): RuleResult | null {
  const normalized = normalizeForWords(text);
  if (BANNED_WORDS.some((word) => normalized.includes(word))) {
    return { verdict: 'block', categories: ['profanity'] };
  }
  return null;
}
