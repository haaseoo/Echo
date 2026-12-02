import type { ModerationCategory } from '@echo/shared';

import { BANNED_WORDS } from './banned-words';

/**
 * 1차 규칙 필터 (docs/decisions/mvp-policies.md "콘텐츠 검토").
 * - 금칙어(욕설·비속어): 차단
 * - URL: 보류 (피싱 위험이 있어 운영자가 확인)
 * 전화번호는 막지 않습니다 (가게 연락처 허용, 2026-12-02).
 * 걸리지 않으면 null을 반환하고 AI 판정으로 넘어갑니다.
 */
export type RuleResult = { verdict: 'block' | 'hold'; categories: ModerationCategory[] };

const URL_PATTERN =
  /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|kr|io|me|ly|co|xyz|site|link|app|gg)\b/i;

/** 금칙어 검사용 정규화: 소문자로 바꾸고 공백·문장부호를 없애 "시 발", "시.발" 같은 우회를 잡습니다. */
function normalizeForWords(text: string) {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

export function checkRules(text: string): RuleResult | null {
  const normalized = normalizeForWords(text);
  if (BANNED_WORDS.some((word) => normalized.includes(word))) {
    return { verdict: 'block', categories: ['profanity'] };
  }

  if (URL_PATTERN.test(text)) return { verdict: 'hold', categories: ['spam'] };
  return null;
}
