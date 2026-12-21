import { describe, expect, it } from 'vitest';

import { splitLinks, splitUrl } from './links';

describe('splitLinks', () => {
  it('주소 앞뒤 글자와 주소를 나눈다', () => {
    expect(splitLinks('여기 https://echo.kr/a 보세요')).toEqual([
      { text: '여기 ' },
      { text: 'https://echo.kr/a', href: 'https://echo.kr/a' },
      { text: ' 보세요' },
    ]);
  });

  it('스킴이 없으면 https를 붙이고 문장 끝 마침표는 뺀다', () => {
    expect(splitLinks('naver.com.')).toEqual([
      { text: 'naver.com', href: 'https://naver.com' },
      { text: '.' },
    ]);
  });

  it('주소가 없으면 그대로 둔다', () => {
    expect(splitLinks('오늘 날씨 좋다')).toEqual([{ text: '오늘 날씨 좋다' }]);
  });
});

describe('splitUrl', () => {
  it('도메인을 따로 꺼낸다', () => {
    expect(splitUrl('https://music.apple.com/kr?x=1')).toEqual({
      scheme: 'https://',
      host: 'music.apple.com',
      rest: '/kr?x=1',
    });
  });
});
