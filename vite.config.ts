import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 상대 경로로 빌드해 어느 하위 경로에 올려도 동작하게 함
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
