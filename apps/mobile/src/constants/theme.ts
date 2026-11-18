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
 * fontWeight 대신 이 이름을 fontFamily로 지정합니다.
 */
export const Fonts = {
  regular: 'Pretendard-Regular',
  semiBold: 'Pretendard-SemiBold',
} as const;

export const Spacing = {
  one: 4,
  two: 8,
  three: 16,
  four: 24,
} as const;

/**
 * 2026-11-13 디자인 규칙의 색 (피그마 「Echo 색」 변수와 같은 값).
 * 밝은 회색 바탕 + 흰 카드 + 짙은 회색(#2B2B2B) 알약 버튼, 글자는 #111111. 그린은 선택 상태·스위치 같은 포인트에만 씁니다.
 */
export const Palette = {
  background: '#F6F6F6',
  surface: '#FFFFFF',
  subtle: '#F2F2F2',
  /** 주 버튼. 순검정이 너무 강하다는 의견으로 짙은 회색으로 바꿈 (2026-11-14) */
  primary: '#2B2B2B',
  brandSoft: '#E6F6EE',
  text: '#111111',
  textSecondary: '#6B6B6B',
  textOnPrimary: '#FFFFFF',
  textBrand: '#00804F',
  divider: '#E8E8E8',
  green: '#00A466',
  error: '#F27575',
  /** 신고·삭제·탈퇴처럼 되돌리기 어려운 동작의 버튼·글자 (2026-11-14). 흰색과의 대비 5.6:1 */
  danger: '#C62828',
  /** 차단 결과 아이콘 원 바탕 */
  dangerSoft: '#FCEBEB',
  /** 물음표 핀(운영 질문) 노랑 (2026-11-16 피그마 확정). 노랑 면 위의 ?는 questionText로 씁니다. */
  question: '#FFC94D',
  /** 노랑 물음표 위의 갈색 ? (대비 6.4:1) */
  questionText: '#6B4A00',
} as const;
