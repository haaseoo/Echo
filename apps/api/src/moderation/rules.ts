import type { ModerationCategory } from '@echo/shared';

import { BANNED_WORDS } from './banned-words';

/**
 * 1차 규칙 필터 (docs/decisions/mvp-policies.md "콘텐츠 검토").
 * - 전화번호, 금칙어(욕설·비속어), 반복 문자: 차단
 * - URL: 보류 (가게 소개처럼 정상적인 경우가 있어 운영자가 확인)
 * 걸리지 않으면 null을 반환하고 AI 판정으로 넘어갑니다.
 */
export type RuleResult = { verdict: 'block' | 'hold'; categories: ModerationCategory[] };

// 휴대전화(010 등)와 지역번호 형식. 구분자는 공백·하이픈·점을 허용합니다.
const PHONE_PATTERNS = [
  /(?:\+?82[\s.-]?)?0?1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/,
  /\b0\d{1,2}[\s.-]\d{3,4}[\s.-]\d{4}\b/,
];
const URL_PATTERN =
  /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|kr|io|me|ly|co|xyz|site|link|app|gg)\b/i;
/** 같은 글자가 10번 이상 이어지면 도배로 봅니다. */
const REPEAT_PATTERN = /(.)\1{9,}/u;

/** 금칙어 검사용 정규화: 소문자로 바꾸고 공백·문장부호를 없애 "시 발", "시.발" 같은 우회를 잡습니다. */
function normalizeForWords(text: string) {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

export function checkRules(text: string): RuleResult | null {
  const categories = new Set<ModerationCategory>();

  if (PHONE_PATTERNS.some((pattern) => pattern.test(text))) categories.add('personal_info');
  if (REPEAT_PATTERN.test(text)) categories.add('spam');
  const normalized = normalizeForWords(text);
  if (BANNED_WORDS.some((word) => normalized.includes(word))) categories.add('profanity');

  if (categories.size > 0) return { verdict: 'block', categories: [...categories] };
  if (URL_PATTERN.test(text)) return { verdict: 'hold', categories: ['spam'] };
  return null;
}
