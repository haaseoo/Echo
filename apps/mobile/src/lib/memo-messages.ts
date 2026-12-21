import {
  countCharacters,
  MEMO_MAX_LENGTH,
  normalizeBody,
  PROVISIONAL,
  type ModerationCategory,
} from '@echo/shared';

/** 차단 사유 범주를 사용자에게 보여 줄 말로 바꿉니다. */
export const CATEGORY_LABELS: Record<ModerationCategory, string> = {
  personal_info: '개인정보나 위치 노출',
  harassment: '특정인을 향한 괴롭힘',
  profanity: '욕설이나 비속어',
  hate_threat: '혐오 표현이나 위협',
  illegal: '불법행위 조장',
  spam: '도배',
};

/** 게시 결과 - 차단 시트의 사유 카드 (피그마 「게시 결과 - 차단」). 제목은 신고 사유 이름과 같게 맞춥니다. */
export const CATEGORY_DETAILS: Record<ModerationCategory, { title: string; detail: string }> = {
  personal_info: {
    title: '개인정보·위치 노출',
    detail:
      '특정인을 유추할 수 있는 이름, 연락처, 정확한 위치가 포함되어 있어요. 해당 부분을 빼고 다시 작성해 주세요.',
  },
  harassment: {
    title: '특정인 괴롭힘',
    detail:
      '특정인을 향한 욕설이나 괴롭힘으로 보이는 표현이 있어요. 해당 부분을 빼고 다시 작성해 주세요.',
  },
  profanity: {
    title: '욕설·비속어',
    detail: '욕설이나 비속어가 있어요. 해당 부분을 빼고 다시 작성해 주세요.',
  },
  hate_threat: {
    title: '혐오·위협 표현',
    detail: '누군가를 혐오하거나 위협하는 표현이 있어요. 해당 부분을 빼고 다시 작성해 주세요.',
  },
  illegal: {
    title: '불법행위 조장',
    detail:
      '사기, 도박처럼 불법행위를 권하거나 홍보하는 내용이 있어요. 해당 부분을 빼고 다시 작성해 주세요.',
  },
  spam: {
    title: '도배',
    detail: '같은 내용을 반복하는 글로 보여요. 이 장소에 남기고 싶은 이야기로 다시 작성해 주세요.',
  },
};

/** 작성 화면의 글자 수 상태. 서버와 같은 방식(앞뒤 공백 제거, 코드 포인트)으로 셉니다. */
export function bodyStatus(text: string) {
  const length = countCharacters(normalizeBody(text));
  return {
    length,
    tooLong: length > MEMO_MAX_LENGTH,
    canSubmit: length > 0 && length <= MEMO_MAX_LENGTH,
    label: `${length} / ${MEMO_MAX_LENGTH}`,
  };
}

/** 게시 전에 기기에서 먼저 확인하는 GPS 정확도. 최종 판단은 서버가 합니다. */
export function isAccuracyEnough(accuracy: number | null | undefined): boolean {
  return (
    typeof accuracy === 'number' &&
    Number.isFinite(accuracy) &&
    accuracy <= PROVISIONAL.GPS_ACCURACY_MAX_METERS
  );
}

/** 작성 실패를 안내 문구로 바꿉니다. 서버 메시지보다 화면 맥락에 맞는 문장을 우선합니다. */
export function writeErrorMessage(error: {
  code: string;
  message: string;
  retryAfterSeconds?: number;
}): string {
  switch (error.code) {
    case 'NETWORK':
      return '서버에 연결할 수 없어요. 연결을 확인하고 다시 시도해 주세요.';
    case 'RATE_LIMITED':
      return error.retryAfterSeconds
        ? `메모는 1분에 한 번 남길 수 있어요. ${error.retryAfterSeconds}초 뒤에 다시 시도해 주세요.`
        : '메모는 1분에 한 번 남길 수 있어요.';
    case 'LOCATION_ACCURACY_LOW':
      return '위치가 정확하지 않아요. 하늘이 보이는 곳에서 잠시 후 다시 시도해 주세요.';
    case 'LOCATION_UNSUPPORTED':
      return '지금 위치는 서비스 지역이 아니에요.';
    case 'UNAUTHENTICATED':
    case 'TOKEN_EXPIRED':
      return '로그인이 필요해요.';
    case 'REQUEST_IN_PROGRESS':
      return '이전 요청을 처리하고 있어요. 잠시 후 다시 시도해 주세요.';
    case 'MEMO_EMPTY':
    case 'MEMO_TOO_LONG':
      return error.message;
    case 'MEMO_DUPLICATE':
      return '같은 내용의 메모가 이미 공개되어 있어요. 다른 이야기를 남겨 주세요.';
    default:
      return '메모를 남기지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}

/** 메모 수정 실패 안내 */
export function editErrorMessage(error: { code: string; message: string }): string {
  switch (error.code) {
    case 'EDIT_WINDOW_CLOSED':
      return '게시하고 10분이 지나 고칠 수 없어요.';
    case 'MODERATION_BLOCKED':
      return '게시할 수 없는 내용이 있어요. 다른 표현으로 고쳐 주세요.';
    case 'MEMO_GONE':
    case 'MEMO_NOT_FOUND':
      return '이미 사라진 메모예요.';
    default:
      return writeErrorMessage(error);
  }
}

/** 스크랩 실패 안내 */
export function scrapErrorMessage(error: { code: string; message: string }): string {
  switch (error.code) {
    case 'SCRAP_NOT_ALLOWED':
      return '작성자가 스크랩을 허용하지 않은 메모예요.';
    case 'LOCATION_OUT_OF_RANGE':
      return '메모가 있는 장소 안에서 스크랩할 수 있어요.';
    case 'MEMO_GONE':
      return '공개가 끝난 메모라 스크랩할 수 없어요.';
    case 'NETWORK':
      return writeErrorMessage(error);
    default:
      return '스크랩하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}

/** 답장 작성 실패 안내 */
export function replyErrorMessage(error: {
  code: string;
  message: string;
  categories?: ModerationCategory[];
}): string {
  switch (error.code) {
    case 'MODERATION_BLOCKED': {
      const reasons = (error.categories ?? []).map((category) => CATEGORY_LABELS[category]);
      return `답장할 수 없는 내용이 있어요${reasons.length ? `: ${reasons.join(', ')}` : '.'}`;
    }
    case 'LOCATION_OUT_OF_RANGE':
      return '처음 답장은 메모가 있는 장소 안에서만 남길 수 있어요.';
    case 'MEMO_GONE':
      return '공개가 끝난 메모라 답장할 수 없어요.';
    case 'REPLY_NOT_FOUND':
      return '답장할 대상을 찾을 수 없어요.';
    case 'NETWORK':
    case 'LOCATION_ACCURACY_LOW':
    case 'LOCATION_UNSUPPORTED':
    case 'UNAUTHENTICATED':
    case 'TOKEN_EXPIRED':
    case 'REQUEST_IN_PROGRESS':
    case 'MEMO_EMPTY':
    case 'MEMO_TOO_LONG':
      return writeErrorMessage(error);
    default:
      return '답장을 남기지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}

/** 메모 목록을 불러오지 못했을 때 안내 */
export function readErrorMessage(error: { code: string; message: string }): string {
  switch (error.code) {
    case 'LOCATION_OUT_OF_RANGE':
      return '이 장소를 벗어나 메모를 볼 수 없어요. 메모가 있는 칸 안으로 가면 열려요.';
    case 'LOCATION_ACCURACY_LOW':
      return '위치가 정확하지 않아요. 잠시 후 다시 시도해 주세요.';
    case 'MEMO_GONE':
      return '공개가 끝난 메모예요.';
    case 'MEMO_NOT_FOUND':
      return '메모를 찾을 수 없어요.';
    case 'LOCATION_UNSUPPORTED':
      return '지금 위치는 서비스 지역이 아니에요.';
    case 'NETWORK':
      return '서버에 연결할 수 없어요. 연결을 확인하고 다시 시도해 주세요.';
    case 'UNAUTHENTICATED':
    case 'TOKEN_EXPIRED':
      return '메모를 보려면 로그인이 필요해요.';
    default:
      return '메모를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}
