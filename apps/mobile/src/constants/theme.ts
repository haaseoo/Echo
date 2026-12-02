/**
 * Echo 디자인 토큰.
 *
 * 구조는 당근 SEED(Apache-2.0)의 두 층을 따릅니다.
 * - 원시값(scale): 색·숫자에 이름만 붙인 값. 화면에서 직접 쓰지 않습니다.
 * - 의미 토큰(semantic): 용도로 이름 붙인 값. 화면은 이것만 씁니다.
 * 글자 단계는 같은 Pretendard를 쓰는 원티드 Montage의 크기·행간을 참고했습니다.
 *
 * 규칙: 그린 + 무채색, 다크 모드 없음, 굵기 2개(Regular·SemiBold).
 */

// ---- 색 ----

/** 원시 색. 피그마 「Echo 색」 변수와 같은 값입니다. 화면에서는 아래 Color를 씁니다. */
const scale = {
  white: '#FFFFFF',
  gray50: '#F6F6F6',
  gray100: '#F2F2F2',
  gray200: '#E8E8E8',
  gray300: '#C7C7C7',
  gray500: '#9E9E9E',
  gray600: '#6B6B6B',
  gray800: '#2B2B2B',
  gray900: '#111111',
  green50: '#E6F6EE',
  green500: '#00A466',
  green700: '#00804F',
  red50: '#FCEBEB',
  red700: '#C62828',
  yellow400: '#FFC94D',
  yellow900: '#6B4A00',
} as const;

/**
 * 의미 색. 이름은 `속성.역할[변형]`입니다.
 * - fg: 글자·아이콘, bg: 면, stroke: 선
 * - 역할: neutral(무채색), brand(그린), critical(오류·위험), question(물음표 핀)
 * - 변형: muted(덜 강조), subtle(가장 약함), solid(진한 면), weak(옅은 면), onSolid(solid 위 글자)
 */
export const Color = {
  fg: {
    neutral: scale.gray900,
    neutralMuted: scale.gray600,
    /** 선택되지 않은 하단 탭. assets/images/tabs/*-inactive.png와 같은 색입니다. */
    neutralSubtle: scale.gray500,
    onSolid: scale.white,
    /** 흰 바탕 위 그린 글자. green500보다 진해서 대비가 충분합니다. */
    brand: scale.green700,
    /** 글자가 아닌 그린 포인트(아이콘·로딩 표시·선택된 탭) */
    brandVivid: scale.green500,
    /** 오류 문구와 되돌리기 어려운 동작(신고·삭제·탈퇴). 흰색과의 대비 5.6:1 */
    critical: scale.red700,
    /** 노랑 물음표 위의 갈색 ? (대비 6.4:1) */
    question: scale.yellow900,
  },
  bg: {
    /** 화면 바탕 (가장 아래 층) */
    layerBasement: scale.gray50,
    /**
     * 지도 위에 반쯤 올라오는 시트(칸 메모, 물음표 핀)의 바탕. 비워 두어 iOS 26 시트의
     * Liquid Glass가 그대로 보이게 합니다 (2026-12-02, Glisse 참고). 끝까지 올리면 iOS가 불투명하게 바꿉니다.
     */
    sheetGlass: 'transparent',
    /** 카드·시트 (그 위 층) */
    layerDefault: scale.white,
    /** 카드 안의 입력칸·옅은 구획 */
    neutralWeak: scale.gray100,
    /** 주 버튼. 순검정이 너무 강하다는 의견으로 짙은 회색 (2026-11-14) */
    neutralSolid: scale.gray800,
    /** 진행 중인 주 버튼 (게시하는 중) */
    neutralSolidMuted: scale.gray600,
    /** 선택 상태·스위치·지도 핀 같은 포인트 */
    brandSolid: scale.green500,
    brandWeak: scale.green50,
    criticalSolid: scale.red700,
    criticalWeak: scale.red50,
    /** 물음표 핀(운영 질문) 노랑 (2026-11-16 피그마 확정) */
    question: scale.yellow400,
  },
  stroke: {
    neutral: scale.gray200,
    /** 시트 손잡이처럼 회색 면 위에서도 보여야 하는 선 */
    neutralStrong: scale.gray300,
    brand: scale.green500,
    /** 눌린 반응 버튼 테두리처럼 진한 그린 선 */
    brandStrong: scale.green700,
    critical: scale.red700,
  },
} as const;

// ---- 글자 ----

/**
 * 글꼴은 iOS·Android 모두 Pretendard이며 굵기는 두 가지만 씁니다.
 * fontWeight 대신 이 이름을 fontFamily로 지정합니다.
 */
export const Fonts = {
  regular: 'Pretendard-Regular',
  semiBold: 'Pretendard-SemiBold',
} as const;

/**
 * 글자 크기 단계. 굵기는 Fonts로 따로 지정합니다. 행간·자간은 화면마다 지금 값을 유지합니다(2026-12-02).
 *   title: { ...Typography.title, fontFamily: Fonts.semiBold, color: Color.fg.neutral }
 *
 * 11~24는 Montage 단계(Caption 2 ~ Title 3)와 같은 크기입니다.
 * 26(화면 제목)과 30(온보딩)은 Echo 피그마 값이라 Montage에 없는 단계입니다.
 */
export const Typography = {
  /** 온보딩 큰 문장 */
  display: { fontSize: 30 },
  /** 화면 제목 (보관함·설정·작성) */
  title: { fontSize: 26 },
  heading1: { fontSize: 24 },
  heading2: { fontSize: 22 },
  heading3: { fontSize: 20 },
  /** 시트 제목, 강조 문장 */
  headline: { fontSize: 18 },
  /** 메모 본문 */
  body1: { fontSize: 17 },
  body2: { fontSize: 16 },
  /** 버튼·목록 항목 */
  label1: { fontSize: 16 },
  label2: { fontSize: 15 },
  caption1: { fontSize: 14 },
  caption2: { fontSize: 13 },
} as const;

// ---- 간격·모서리 ----

/** 간격 단계. 4의 배수를 기본으로 하고 시각 보정에만 2 단위를 씁니다. 이름의 숫자 × 4 = px */
export const Space = {
  x0_5: 2,
  x1: 4,
  x1_5: 6,
  x2: 8,
  x2_5: 10,
  x3: 12,
  x3_5: 14,
  x4: 16,
  x4_5: 18,
  x5: 20,
  x6: 24,
  x7: 28,
  x8: 32,
  /** 화면 좌우 기본 여백 */
  gutter: 20,
  /** 카드 안쪽 여백 */
  cardPadding: 20,
} as const;

/** 모서리 단계. 이름의 숫자 × 4 = px. full은 알약·원 모양 */
export const Radius = {
  r1: 4,
  r2: 8,
  r3: 12,
  r4: 16,
  r5: 20,
  r6: 24,
  full: 999,
  /** 카드·시트 안 묶음 */
  card: 24,
  /** 지도 위에 떠 있는 카드(물음표 핀 카드, 알림 토스트). 피그마 값이라 단계 밖입니다. */
  floatingCard: 22,
} as const;

// ---- 다크 모드 잔재 ----

/**
 * use-theme.ts(지도 오류 안내, 안드로이드 탭 배경)만 씁니다. 다크 모드는 하지 않기로 했지만(2026-11-15)
 * app.json의 userInterfaceStyle과 함께 따로 정리합니다.
 */
export const Colors = {
  light: {
    text: '#1A1A1A',
    textSecondary: scale.gray600,
    background: scale.white,
    surface: '#F2F3F5',
  },
  dark: {
    text: '#F5F5F3',
    textSecondary: '#A8A8A8',
    background: '#121212',
    surface: '#232323',
  },
} as const;
