/// <reference types="node" />
import type { Plugin } from 'vite';

/** 개발 서버 전용: Codex가 그림 파일을 쓰는 중에 감시하면 EBUSY가 나서 서버가 죽음 → 경고만 남기고 계속 */
export function artToolsPlugin(): Plugin {
  return {
    name: 'art-tools',
    apply: 'serve',
    configureServer(server) {
      server.watcher.on('error', (err) => server.config.logger.warn(`[watch] ${(err as Error).message}`));
    },
  };
}
