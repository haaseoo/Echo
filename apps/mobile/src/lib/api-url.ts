/** 개발 중 API 서버 포트 (apps/api의 기본 PORT) */
export const DEV_API_PORT = 4000;

type Input = {
  /** EXPO_PUBLIC_API_URL. 값이 있으면 항상 이 주소를 씁니다. */
  override?: string;
  /** 개발 빌드인지 (__DEV__) */
  isDev: boolean;
  platform: string;
  /** 앱이 번들을 받아 온 Metro 주소 (예: "172.30.57.10:8081"). Constants.expoConfig.hostUri */
  metroHostUri?: string | null;
};

/**
 * API 서버 주소를 정합니다.
 *
 * 개발 중에는 API 서버가 Metro와 같은 컴퓨터에서 돌기 때문에, 앱이 Metro에 접속한 주소를 그대로 씁니다.
 * 실기기가 Wi-Fi로 붙든 USB 케이블로 붙든 Metro에 닿은 경로로 API에도 닿으므로 IP를 따로 넣지 않아도 됩니다.
 */
export function resolveApiUrl({ override, isDev, platform, metroHostUri }: Input): string {
  if (override) return override;

  // Android 에뮬레이터에서 Mac의 localhost는 10.0.2.2 입니다.
  const fallbackHost = platform === 'android' ? '10.0.2.2' : 'localhost';
  const metroHost = isDev ? hostname(metroHostUri) : undefined;
  const host =
    !metroHost || (platform === 'android' && isLoopback(metroHost)) ? fallbackHost : metroHost;
  return `http://${host}:${DEV_API_PORT}`;
}

/** "host:port" 또는 "[ipv6]:port"에서 호스트만 꺼냅니다. */
function hostname(hostUri?: string | null): string | undefined {
  if (!hostUri) return undefined;
  const authority = hostUri.replace(/^[a-z]+:\/\//i, '').split('/')[0] ?? '';
  const host = authority.startsWith('[')
    ? authority.slice(0, authority.indexOf(']') + 1)
    : authority.split(':')[0];
  return host || undefined;
}

function isLoopback(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}
