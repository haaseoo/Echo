import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// React Native에 의존하지 않는 src/lib, src/constants 모듈만 테스트합니다.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: { include: ['src/**/*.test.ts'] },
});
