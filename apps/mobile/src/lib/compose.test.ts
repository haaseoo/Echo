import { describe, expect, it } from 'vitest';

import { setLocationScript, setPinsScript } from './map-bridge';
import { bodyStatus, CATEGORY_LABELS, isAccuracyEnough, writeErrorMessage } from './memo-messages';
import { distanceMeters, shouldRefetchNearby } from './nearby';
import { createRequestKey } from './request-key';

describe('작성 화면 글자 수', () => {
  it('서버와 같이 앞뒤 공백을 빼고 코드 포인트로 센다', () => {
    expect(bodyStatus('  안녕  ')).toMatchObject({ length: 2, label: '2 / 100', canSubmit: true });
    expect(bodyStatus('👍'.repeat(100))).toMatchObject({ length: 100, canSubmit: true });
  });

  it('비어 있거나 100자를 넘으면 게시할 수 없다', () => {
    expect(bodyStatus('   ').canSubmit).toBe(false);
    expect(bodyStatus('가'.repeat(101))).toMatchObject({ tooLong: true, canSubmit: false });
  });
});

describe('위치 정확도', () => {
  it('오차 65m 이하만 충분하다고 본다', () => {
    expect(isAccuracyEnough(65)).toBe(true);
    expect(isAccuracyEnough(66)).toBe(false);
    expect(isAccuracyEnough(null)).toBe(false);
    expect(isAccuracyEnough(Number.NaN)).toBe(false);
  });
});

describe('안내 문구', () => {
  it('모든 차단 범주에 안내 문구가 있다', () => {
    expect(Object.keys(CATEGORY_LABELS).sort()).toEqual(
      ['harassment', 'hate_threat', 'illegal', 'personal_info', 'profanity', 'spam'].sort(),
    );
  });

  it('간격 제한은 남은 초를 알려 준다', () => {
    expect(
      writeErrorMessage({ code: 'RATE_LIMITED', message: '', retryAfterSeconds: 12 }),
    ).toContain('12초');
  });

  it('알 수 없는 오류는 일반 안내를 쓰고 서버 메시지를 그대로 노출하지 않는다', () => {
    expect(writeErrorMessage({ code: 'INTERNAL', message: 'stack trace' })).not.toContain('stack');
  });
});

// 서버(z.uuid())가 받는 RFC 4122 형식: 버전 4, variant 8~b
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('Idempotency-Key', () => {
  it('서버가 받는 UUID 형식이고 매번 다르다', () => {
    const a = createRequestKey();
    const b = createRequestKey();
    expect(a).toMatch(UUID_V4);
    expect(a).not.toBe(b);
    expect(createRequestKey(() => 0.999999)).toMatch(UUID_V4);
    expect(createRequestKey(() => 0)).toMatch(UUID_V4);
  });
});

describe('주변 메모 재조회', () => {
  const here = { latitude: 37.5665, longitude: 126.978 };
  // 위도 0.0002도는 약 22m, 0.0003도는 약 33m
  const near = { latitude: 37.5667, longitude: 126.978 };
  const moved = { latitude: 37.5668, longitude: 126.978 };

  it('처음이거나 25m 이상 움직였을 때만 다시 불러온다', () => {
    expect(shouldRefetchNearby(null, here)).toBe(true);
    expect(distanceMeters(here, near)).toBeLessThan(25);
    expect(shouldRefetchNearby(here, near)).toBe(false);
    expect(distanceMeters(here, moved)).toBeGreaterThan(25);
    expect(shouldRefetchNearby(here, moved)).toBe(true);
  });
});

describe('지도 스크립트', () => {
  it('핀에는 검사한 숫자와 불리언만 넣는다', () => {
    const script = setPinsScript([
      { latitude: 37.5, longitude: 127, count: 2, accessible: true, column: 10, row: 20 },
      { latitude: Number.NaN, longitude: 127, count: 1, accessible: false, column: 1, row: 1 },
      { latitude: 37.5, longitude: 127, count: 1.5, accessible: false, column: 1, row: 1 },
      { latitude: 37.5, longitude: 127, count: 1, accessible: false, column: 1.5, row: 1 },
      {
        latitude: 37.5,
        longitude: 127,
        count: 1,
        column: 11,
        row: 20,
        accessible: '); alert(1); (' as unknown as boolean,
      },
    ]);
    expect(script).toBe(
      'window.echoMap.setPins([[37.5,127,2,true,false,10,20],[37.5,127,1,false,false,11,20]]); true;',
    );
  });

  it('게시 중인 내 메모 핀은 따로 표시한다', () => {
    expect(
      setPinsScript([
        {
          latitude: 37.5,
          longitude: 127,
          count: 1,
          accessible: true,
          pending: true,
          column: 10,
          row: 20,
        },
      ]),
    ).toBe('window.echoMap.setPins([[37.5,127,1,true,true,10,20]]); true;');
  });

  it('위치가 숫자가 아니면 내 위치 표시를 지운다', () => {
    expect(setLocationScript({ latitude: Number.NaN, longitude: 1 })).toContain('clearLocation');
  });
});
