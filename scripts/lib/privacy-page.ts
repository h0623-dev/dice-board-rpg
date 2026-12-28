/// <reference types="node" />
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { PRIVACY_FILE } from '../../src/game/privacy';

/**
 * 빌드 전용: 첫 화면 파일을 privacy.html 이름으로 한 벌 더 둠.
 * 처리방침 주소(구글 로그인 설정에 등록)로 들어와도 같은 게임이 열리고, 게임이 주소를 보고 처리방침 화면을 그림.
 */
export function privacyPagePlugin(): Plugin {
  return {
    name: 'privacy-page',
    apply: 'build',
    writeBundle(options) {
      if (options.dir) copyFileSync(join(options.dir, 'index.html'), join(options.dir, PRIVACY_FILE));
    },
  };
}
