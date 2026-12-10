import { defineConfig } from 'vitest/config';
import { artToolsPlugin } from './scripts/lib/art-server';

export default defineConfig({
  // 상대 경로로 빌드해 어느 하위 경로에 올려도 동작하게 함
  base: './',
  // 개발 서버 전용: 체스맨 말 그림 렌더 도구의 저장 창구 (빌드에는 들어가지 않음)
  plugins: [artToolsPlugin()],
  server: {
    // 게임이 읽지 않는 그림 작업 폴더는 감시하지 않음 (3D 기준 그림, 모델, Codex 기록, 앱 아이콘)
    watch: { ignored: ['**/art/refs/**', '**/art/models/**', '**/art/.codex-logs/**', '**/public/icons/**'] },
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
