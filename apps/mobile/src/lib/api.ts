import { healthResponseSchema, type HealthResponse } from '@echo/shared';
import { Platform } from 'react-native';

// Android 에뮬레이터에서 Mac의 localhost는 10.0.2.2 입니다.
const defaultApiUrl = Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? defaultApiUrl;

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${API_URL}/health`, { signal });
  return healthResponseSchema.parse(await response.json());
}
