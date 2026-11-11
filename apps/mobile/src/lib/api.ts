import { healthResponseSchema, type HealthResponse } from '@echo/shared';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { createApiClient } from './api-client';
import { resolveApiUrl } from './api-url';
import { memoEvents } from './memo-events';
import { createSubmissionStore } from './memo-submission';
import { createRequestKey } from './request-key';
import { sessionStore } from './session';

export { ApiRequestError } from './api-client';

export const API_URL = resolveApiUrl({
  override: process.env.EXPO_PUBLIC_API_URL,
  isDev: __DEV__,
  platform: Platform.OS,
  metroHostUri: Constants.expoConfig?.hostUri,
});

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
