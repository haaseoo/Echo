/** 설계 발표 자료의 브랜드 색을 기준으로 합니다. */
export const Colors = {
  brand: '#00A466',
  accent: '#F27575',
  light: {
    text: '#1A1A1A',
    textSecondary: '#6B6B6B',
    background: '#FFFFFF',
    surface: '#F5F5F3',
  },
  dark: {
    text: '#F5F5F3',
    textSecondary: '#A8A8A8',
    background: '#121212',
    surface: '#232323',
  },
} as const;

export const Spacing = {
  one: 4,
  two: 8,
  three: 16,
  four: 24,
} as const;
