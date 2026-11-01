/** 서비스 규칙의 기준은 docs/product-baseline.md 입니다. 값을 바꾸면 문서도 함께 수정합니다. */

/** 메모 최대 길이 (공백 포함) */
export const MEMO_MAX_LENGTH = 100;

/** 메모 기본 공개 시간 */
export const TTL_BASE_HOURS = 24;
/** 답장이 달릴 때마다 늘어나는 공개 시간 */
export const TTL_EXTEND_HOURS = 3;
/** 메모 최대 공개 시간 */
export const TTL_MAX_HOURS = 72;

/** 위치 격자 한 칸의 크기. 기본 열람 거리도 같은 값을 사용합니다. */
export const GRID_SIZE_METERS = 100;

/** 같은 메모에 이 횟수 이상 신고가 쌓이면 즉시 비공개합니다. */
export const REPORT_AUTO_HIDE_COUNT = 3;
