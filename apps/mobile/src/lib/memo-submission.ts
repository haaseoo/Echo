import {
  cellCenter,
  cellOf,
  type LatLng,
  type LocationInput,
  type MemoWriteResult,
  type ModerationCategory,
} from '@echo/shared';

import { ApiRequestError } from './api-client';
import { writeErrorMessage } from './memo-messages';

/**
 * 메모 게시를 화면과 분리해 진행합니다.
 *
 * 작성 시트는 결과가 나올 때까지 "게시하는 중"으로 기다리고 (피그마 「게시 흐름 (v2)」),
 * 오래 걸리거나 사용자가 시트를 닫으면 `toBackground()`로 지도에서 이어서 기다립니다.
 * 지도는 진행 중인 내 메모를 "게시 중" 핀으로 보여 주고 결과를 안내합니다.
 * 다른 사람에게는 서버 검토를 통과해 공개된 뒤에만 보입니다 (사전 검토 원칙 유지).
 */
/** questionId: 물음표 핀 질문에 답하는 메모 */
export type Draft = { body: string; scrapAllowed: boolean; questionId?: string };

type SubmissionState =
  | { status: 'sending'; draft: Draft; center: LatLng }
  | { status: 'published'; draft: Draft; center: LatLng; memoId: string }
  | { status: 'held'; draft: Draft }
  | { status: 'blocked'; draft: Draft; categories: ModerationCategory[] }
  | { status: 'failed'; draft: Draft; center: LatLng; message: string; retryable: boolean };

/** background: 작성 시트가 닫혀 지도에서 결과를 기다리는 중 */
export type Submission = SubmissionState & { background: boolean };

type Deps = {
  createMemo: (
    input: { body: string; scrapAllowed: boolean; questionId?: string; location: LocationInput },
    requestKey: string,
  ) => Promise<MemoWriteResult>;
  newRequestKey: () => string;
  onPublished?: () => void;
};

type Listener = () => void;

export function createSubmissionStore(deps: Deps) {
  let current: Submission | null = null;
  // 재시도할 때 같은 요청으로 보내기 위해 마지막 요청을 보관합니다 (화면에는 내보내지 않음).
  let lastRequest: { draft: Draft; location: LocationInput; requestKey: string } | null = null;
  const listeners = new Set<Listener>();

  function notify() {
    listeners.forEach((listener) => listener());
  }

  function set(next: Submission | null) {
    current = next;
    notify();
  }

  /** 결과를 반영합니다. 시트를 닫고 기다리던 중이었는지는 그대로 이어받습니다. */
  function settle(next: SubmissionState) {
    set({ ...next, background: current?.background ?? false });
  }

  async function send(
    draft: Draft,
    location: LocationInput,
    requestKey: string,
    background: boolean,
  ) {
    const center = cellCenter(cellOf(location));
    lastRequest = { draft, location, requestKey };
    set({ status: 'sending', draft, center, background });
    try {
      const result = await deps.createMemo({ ...draft, location }, requestKey);
      lastRequest = null;
      if (result.status === 'published') {
        settle({ status: 'published', draft, center, memoId: result.memo.id });
        deps.onPublished?.();
      } else {
        settle({ status: 'held', draft });
      }
    } catch (err) {
      const error = err instanceof ApiRequestError ? err : new ApiRequestError(0, 'INTERNAL', '');
      if (error.code === 'MODERATION_BLOCKED') {
        lastRequest = null;
        settle({ status: 'blocked', draft, categories: error.categories ?? [] });
        return;
      }
      // 연결 오류·서버 오류·처리 중이면 같은 키로 다시 보낼 수 있습니다. 그 밖의 오류는 결과가 확정된 것입니다.
      const retryable =
        error.code === 'NETWORK' ||
        error.code === 'REQUEST_IN_PROGRESS' ||
        error.status >= 500 ||
        error.status === 0;
      if (!retryable) lastRequest = null;
      settle({ status: 'failed', draft, center, message: writeErrorMessage(error), retryable });
    }
  }

  return {
    get: () => current,
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** 진행 중인 게시가 있으면 새로 시작하지 않습니다. */
    submit(draft: Draft, location: LocationInput): boolean {
      if (current?.status === 'sending') return false;
      void send(draft, location, deps.newRequestKey(), false);
      return true;
    },

    /** 연결 오류 등으로 실패한 게시를 같은 요청(같은 키)으로 다시 보냅니다. */
    retry(): boolean {
      if (current?.status !== 'failed' || !current.retryable || !lastRequest) return false;
      const { draft, location, requestKey } = lastRequest;
      void send(draft, location, requestKey, current.background);
      return true;
    },

    /** 고쳐 쓰기 위해 작성 화면이 이전 내용을 읽습니다. 공개된 메모는 돌려주지 않습니다. */
    draftToEdit(): Draft | null {
      if (current?.status === 'blocked' || current?.status === 'failed') return current.draft;
      return null;
    },

    /** 작성 시트가 닫혔습니다. 이후 결과는 지도에서 안내합니다. */
    toBackground() {
      if (!current || current.background) return;
      current = { ...current, background: true };
      notify();
    },

    dismiss() {
      if (current?.status === 'sending') return;
      lastRequest = null;
      set(null);
    },
  };
}

export type SubmissionStore = ReturnType<typeof createSubmissionStore>;
