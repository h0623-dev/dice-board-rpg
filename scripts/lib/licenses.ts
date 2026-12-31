/// <reference types="node" />
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { LICENSE_FILE } from '../../src/game/licenses';

/**
 * 게임과 함께 나가는 남의 코드와 글꼴의 이용 허락 전문을 파일 하나로 모음 (빌드 때 만듦).
 * 엔진과 글꼴의 이용 허락이 「전문을 함께 나눠 줄 것」을 조건으로 하므로 꼭 들어가야 함.
 */
export function licenseText(root: string): string {
  const read = (p: string) => readFileSync(join(root, 'node_modules', p), 'utf8');
  const phaser = 'phaser/src';
  /** 코드 첫머리 설명글에서 이용 허락만 떼어 냄 */
  const note = (p: string, from: RegExp) => {
    const src = read(p);
    const at = src.search(from);
    if (at < 0) throw new Error(`이용 허락을 찾지 못함: ${p}`);
    return src.slice(at, src.indexOf('*/', at)).replace(/^ ?\* ?/gm, '').trim();
  };
  const parts: [string, string][] = [
    ['페이저 (게임 엔진) - Phaser', read('phaser/LICENSE.md')],
    ['이벤트이미터3 (엔진 안의 알림 부품) - EventEmitter3', read('eventemitter3/LICENSE')],
    ['매터 (엔진 안의 물리 부품) - Matter.js', note(`${phaser}/physics/matter-js/lib/license.js`, /The MIT License/)],
    ['이어컷 (엔진 안의 도형 나누기) - Earcut', note(`${phaser}/geom/polygon/Earcut.js`, /ISC License/)],
    ['심플리파이 (엔진 안의 선 다듬기) - Simplify.js', note(`${phaser}/geom/polygon/Simplify.js`, /Copyright \(c\) 2017/)],
    ['프리텐다드 (화면 글꼴) - Pretendard', read('pretendard/dist/LICENSE.txt')],
  ];
  const rule = '='.repeat(72);
  return `굴려라 기사단 - 등불 전쟁 연대기\n게임에 쓴 코드와 글꼴의 이용 허락 전문입니다. 만든 이들의 글이라 원문 그대로 싣습니다.\n\n${parts.map(([name, body]) => `${rule}\n${name}\n${rule}\n\n${body.trim()}\n`).join('\n')}`;
}

export function licensePlugin(): Plugin {
  return {
    name: 'licenses',
    apply: 'build',
    writeBundle(options) {
      if (options.dir) writeFileSync(join(options.dir, LICENSE_FILE), licenseText(process.cwd()));
    },
  };
}
