import { healthResponseSchema, type HealthResponse } from '@echo/shared';
import { Platform } from 'react-native';

import { createApiClient } from './api-client';
import { memoEvents } from './memo-events';
import { createSubmissionStore } from './memo-submission';
import { createRequestKey } from './request-key';
import { sessionStore } from './session';

export { ApiRequestError } from './api-client';

// Android 에뮬레이터에서 Mac의 localhost는 10.0.2.2 입니다.
const defaultApiUrl = Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? defaultApiUrl;

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${API_URL}/health`, { signal });
  return healthResponseSchema.parse(await response.json());
}

export const api = createApiClient({ baseUrl: API_URL, session: sessionStore });

/** 메모 게시 진행 상태. 작성 화면이 시작하고 지도가 결과를 보여 줍니다. */
export const submissions = createSubmissionStore({
  createMemo: (input, requestKey) => api.createMemo(input, requestKey),
  newRequestKey: createRequestKey,
  onPublished: memoEvents.published,
});
