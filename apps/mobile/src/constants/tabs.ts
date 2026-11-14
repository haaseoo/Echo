/**
 * 하단 탭 구성입니다 (docs/decisions/mvp-policies.md "화면 구조").
 * 왼쪽부터 아카이브 · 지도 · 마이페이지이며 (피그마 시안 9a·9b의 하단 탭), 지도를 가운데 두고 앱 시작 시 선택합니다.
 * 답장 릴레이, 알림, 메모 작성, 메모맵은 하단 탭으로 추가하지 않습니다.
 *
 * `name`은 src/app/(tabs)/ 의 라우트 파일 이름과 같아야 합니다.
 */
export const TABS = [
  { name: 'scrapbook', label: '아카이브' },
  { name: 'index', label: '지도' },
  { name: 'mypage', label: '마이페이지' },
] as const;

export type TabName = (typeof TABS)[number]['name'];

/** 앱 시작 시 열리는 탭 */
export const INITIAL_TAB: TabName = 'index';
