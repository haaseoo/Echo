import { useSyncExternalStore } from 'react';

import { submissions } from '@/lib/api';

/** 진행 중이거나 마지막으로 끝난 내 메모 게시 상태 */
export function useSubmission() {
  return useSyncExternalStore(submissions.subscribe, submissions.get, submissions.get);
}
