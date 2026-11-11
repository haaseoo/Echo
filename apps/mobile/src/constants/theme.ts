/** 설계 발표 자료의 브랜드 색을 기준으로 합니다. */
export const Colors = {
  brand: '#00A466',
  accent: '#F27575',
  /** 선택되지 않은 하단 탭의 아이콘·라벨 색. assets/images/tabs/*-inactive.png와 같은 색입니다. */
  tabInactive: '#9E9E9E',
  light: {
    text: '#1A1A1A',
    textSecondary: '#6B6B6B',
    background: '#FFFFFF',
    surface: '#F2F3F5',
  },
  dark: {
    text: '#F5F5F3',
    textSecondary: '#A8A8A8',
    background: '#121212',
    surface: '#232323',
  },
} as const;

/**
 * 글꼴은 iOS·Android 모두 Pretendard이며 굵기는 두 가지만 씁니다.
 * 로고 `echo.`만 예외로 SUIT ExtraBold를 씁니다. 다른 텍스트에는 `logo`를 쓰지 않습니다.
 * fontWeight 대신 이 이름을 fontFamily로 지정합니다.
 */
export const Fonts = {
  regular: 'Pretendard-Regular',
  semiBold: 'Pretendard-SemiBold',
  logo: 'SUIT-ExtraBold',
} as const;

export const Spacing = {
  one: 4,
  two: 8,
  three: 16,
  four: 24,
} as const;
