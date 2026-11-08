import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // 테스트 전용 DB(echo_test)를 만들고 마이그레이션을 적용합니다.
    globalSetup: ['./src/test/global-setup.ts'],
  },
});
