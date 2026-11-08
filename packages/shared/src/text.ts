/**
 * 글자 수를 셉니다. 공백을 포함하고, 코드 포인트 단위로 셉니다.
 * 앱의 `현재 글자 수 / 100` 표시와 서버 검증이 같은 함수를 사용해야 결과가 일치합니다.
 */
export function countCharacters(text: string): number {
  return Array.from(text).length;
}

/** 앞뒤 공백만 제거합니다. 본문 안의 공백과 줄바꿈은 그대로 둡니다. */
export function normalizeBody(text: string): string {
  return text.trim();
}
