/**
 * 서비스 규칙의 기준은 docs/decisions/mvp-policies.md 입니다. 값을 바꾸면 문서도 함께 수정합니다.
 * 팀이 확정한 값만 이 파일에 둡니다. 확정되지 않은 값은 아래 PROVISIONAL에 둡니다.
 */

/** 메모 최대 길이 (공백 포함) */
export const MEMO_MAX_LENGTH = 100;
/** 답장 최대 길이 (공백 포함) */
export const REPLY_MAX_LENGTH = 100;
/** 메모 한 개에 첨부할 수 있는 사진 수 */
export const MEMO_MAX_IMAGES = 1;
/** 허용하는 사진 형식. 동영상과 애니메이션 이미지는 받지 않습니다. */
export const MEMO_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg'] as const;

/** 메모 기본 공개 시간 */
export const TTL_BASE_HOURS = 24;
/** 답장이 공개될 때마다 늘어나는 공개 시간 */
export const TTL_EXTEND_HOURS = 3;
/** 메모 최대 공개 시간 (원본 최초 공개 시각 기준) */
export const TTL_MAX_HOURS = 72;

/** 작성 후 수정할 수 있는 시간 */
export const MEMO_EDIT_WINDOW_MINUTES = 10;
/** 사용자별 메모 생성 최소 간격 */
export const MEMO_CREATE_INTERVAL_SECONDS = 60;

/** 위치 격자 한 칸의 크기 */
export const GRID_SIZE_METERS = 100;
/** 작성·열람 기준 거리. 사용자와 격자 중심점의 거리가 이 값 이하여야 합니다. */
export const ACCESS_DISTANCE_METERS = 100;
/** 주변 조회를 다시 요청하는 최소 이동 거리 (최초 진입과 직접 새로고침은 제외) */
export const NEARBY_REFRESH_DISTANCE_METERS = 25;

/**
 * 칸 메모 목록 맨 위에 올리는 메모의 최소 답장+반응 수. 합이 가장 큰 메모 1개를 올립니다 (2026-12-04).
 */
export const FEATURED_MEMO_MIN_ENGAGEMENT = 2;

/** 상세 화면에서 미리 보여 주는 답장 수 */
export const REPLY_PREVIEW_COUNT = 5;

/** 메모 반응 종류. 한 사람당 메모별 1개이며, 같은 반응을 다시 누르면 취소합니다. */
export const REACTION_KINDS = ['hug_heart', 'paw', 'rose'] as const;

/** 서로 다른 사용자의 신고가 이 횟수에 이르면 즉시 비공개합니다. */
export const REPORT_AUTO_HIDE_COUNT = 5;

/** AI 판정 기록 보관 기간 */
export const MODERATION_LOG_RETENTION_DAYS = 30;
/** 탈퇴 후 사용자 행을 보관하는 기간 */
export const ACCOUNT_DELETION_GRACE_DAYS = 30;

/** 날짜를 표시할 때 사용하는 시간대. 저장은 UTC로 합니다. */
export const DISPLAY_TIME_ZONE = 'Asia/Seoul';

/**
 * 팀 확정 전 임시값입니다. 노션과 명세에 수치가 없어 개발용으로 정했습니다.
 * docs/decisions/mvp-policies.md의 "확정 필요" 목록과 함께 관리합니다.
 */
export const PROVISIONAL = {
  /**
   * 이 값보다 GPS 오차가 크면 위치 인증을 거절하고 재시도를 안내합니다.
   * iPhone이 실내에서 Wi-Fi로 위치를 잡을 때 흔히 보고하는 65m를 받아들이도록 정했습니다.
   */
  GPS_ACCURACY_MAX_METERS: 65,
  /** 지도에 핀(개수만)을 보여 주는 범위. 현재 격자에서 가로·세로 이 칸 수까지 조회합니다. */
  NEARBY_PIN_RADIUS_CELLS: 10,
  /** 만료된 공개 메모 행을 완전히 지우기까지의 기간 (노션 "7일 후 완전소멸"을 공개 잔여 데이터에만 적용) */
  EXPIRED_MEMO_PURGE_DAYS: 7,
  /**
   * 물음표 핀 카드에서 거리와 관계없이 미리 보여 주는 답 메모 수 (최신순). 2026-11-27 제안, 팀 확인 전.
   * 그 칸의 나머지 메모와 상세·답장은 지금처럼 그 칸 안에서만 열립니다.
   */
  QUESTION_ANSWER_PREVIEW_COUNT: 3,
} as const;
