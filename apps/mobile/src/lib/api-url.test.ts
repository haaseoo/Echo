import { describe, expect, it } from 'vitest';

import { resolveApiUrl } from './api-url';

describe('resolveApiUrl', () => {
  it('EXPO_PUBLIC_API_URL이 있으면 그 주소를 쓴다', () => {
    expect(
      resolveApiUrl({
        override: 'https://staging.example.com',
        isDev: true,
        platform: 'ios',
        metroHostUri: '172.30.57.10:8081',
      }),
    ).toBe('https://staging.example.com');
  });

  it('개발 중에는 Metro에 접속한 주소의 호스트를 쓴다', () => {
    expect(resolveApiUrl({ isDev: true, platform: 'ios', metroHostUri: '172.30.57.10:8081' })).toBe(
      'http://172.30.57.10:4000',
    );
    // 실기기를 USB 케이블로 연결한 경우
    expect(
      resolveApiUrl({ isDev: true, platform: 'ios', metroHostUri: '169.254.235.20:8081' }),
    ).toBe('http://169.254.235.20:4000');
    expect(resolveApiUrl({ isDev: true, platform: 'ios', metroHostUri: '[fe80::1]:8081' })).toBe(
      'http://[fe80::1]:4000',
    );
  });

  it('iOS 시뮬레이터가 localhost로 붙으면 localhost를 쓴다', () => {
    expect(resolveApiUrl({ isDev: true, platform: 'ios', metroHostUri: 'localhost:8081' })).toBe(
      'http://localhost:4000',
    );
  });

  it('Android에서 Metro 주소가 localhost이면 에뮬레이터용 10.0.2.2를 쓴다', () => {
    expect(
      resolveApiUrl({ isDev: true, platform: 'android', metroHostUri: 'localhost:8081' }),
    ).toBe('http://10.0.2.2:4000');
    expect(
      resolveApiUrl({ isDev: true, platform: 'android', metroHostUri: '192.168.0.10:8081' }),
    ).toBe('http://192.168.0.10:4000');
  });

  it('Metro 주소를 모르거나 개발 빌드가 아니면 기본 주소를 쓴다', () => {
    expect(resolveApiUrl({ isDev: true, platform: 'ios', metroHostUri: null })).toBe(
      'http://localhost:4000',
    );
    expect(resolveApiUrl({ isDev: true, platform: 'android' })).toBe('http://10.0.2.2:4000');
    expect(
      resolveApiUrl({ isDev: false, platform: 'ios', metroHostUri: '172.30.57.10:8081' }),
    ).toBe('http://localhost:4000');
  });
});
