import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { INITIAL_TAB, TABS } from './tabs';

const appDir = fileURLToPath(new URL('../app/(tabs)/', import.meta.url));

describe('하단 탭', () => {
  it('아카이브 · 지도 · 마이페이지 3개를 이 순서로 둔다', () => {
    expect(TABS.map((tab) => tab.label)).toEqual(['아카이브', '지도', '마이페이지']);
  });

  it('지도 탭이 가운데에 있고 앱 시작 시 선택된다', () => {
    expect(TABS[1].name).toBe('index');
    expect(INITIAL_TAB).toBe('index');
  });

  it('탭마다 src/app/(tabs)/ 에 라우트 파일이 있다', () => {
    for (const tab of TABS) {
      expect(existsSync(`${appDir}${tab.name}.tsx`), tab.name).toBe(true);
    }
  });

  it('답장 릴레이·알림·메모 작성·메모맵을 탭으로 두지 않는다', () => {
    const labels: string[] = TABS.map((tab) => tab.label);
    for (const forbidden of ['답장', '릴레이', '알림', '작성', '메모맵']) {
      expect(
        labels.some((label) => label.includes(forbidden)),
        forbidden,
      ).toBe(false);
    }
  });
});
