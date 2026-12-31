import { defineConfig } from 'vitest/config';
import { artToolsPlugin } from './scripts/lib/art-server';
import { licensePlugin } from './scripts/lib/licenses';
import { privacyPagePlugin } from './scripts/lib/privacy-page';
import { slimManifestPlugin } from './scripts/lib/slim-manifest';

export default defineConfig(({ command }) => ({
  // 상대 경로로 빌드해 어느 하위 경로에 올려도 동작하게 함
  base: './',
  // 개발 서버 전용: 체스맨 말 그림 렌더 도구의 저장 창구 (빌드에는 들어가지 않음)
  // 빌드 전용: 그림 목록은 id·경로만 넣음 (Codex 지시문 300KB 빼기)
  plugins: [artToolsPlugin(), slimManifestPlugin(), privacyPagePlugin(), licensePlugin()],
  server: {
    // 게임이 읽지 않는 그림 작업 폴더는 감시하지 않음 (3D 기준 그림, 모델, Codex 기록). public은 감시해야 새 파일을 내어 줌
    watch: { ignored: ['**/art/refs/**', '**/art/models/**', '**/art/.codex-logs/**'] },
  },
  // 빌드에서는 Phaser가 미리 줄여 둔 ESM 파일을 씀 (gzip 340KB → 317KB). 개발 서버는 읽기 쉬운 원본
  resolve: command === 'build' ? { alias: [{ find: /^phaser$/, replacement: 'phaser/dist/phaser.esm.min.js' }] } : {},
  build: {
    // Phaser 엔진은 따로 떼어 둠: 게임 코드만 바뀐 배포에서는 다시 받지 않고 브라우저 캐시를 씀
    rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } },
    chunkSizeWarningLimit: 1300,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
}));
