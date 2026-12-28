import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRIVACY, isPrivacyPath } from '../src/game/privacy';

// [절대 규칙] UI는 HTML로 짜지 않음 (사용자 지시 2026-12-27, 2026-12-28). 화면에 보이는 것은 모두 Phaser로 그림
const root = resolve(__dirname, '..');
const walk = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return n === 'node_modules' || n.startsWith('.') ? [] : statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });
const code = ['src', 'server/src'].flatMap(walk).filter((f) => f.endsWith('.ts'));
const hits = (re: RegExp) => code.flatMap((f) => [...readFileSync(join(root, f), 'utf8').matchAll(re)].map((m) => `${f}: ${m[1] ?? m[0]}`)).sort();

describe('UI는 HTML로 짜지 않는다', () => {
  it('게임과 함께 나가는 HTML·CSS 파일은 첫 화면(index.html) 하나뿐', () => {
    const own = ['src', 'public', 'server/src', 'android'].flatMap(walk).filter((f) => /\.(html?|css|scss)$/i.test(f));
    const top = readdirSync(root).filter((f) => /\.(html?|css|scss)$/i.test(f));
    expect([...top, ...own]).toEqual(['index.html']);
  });

  it('첫 화면에는 그림판과 게임 자리만 있고 글이나 단추가 없다', () => {
    const body = /<body>([\s\S]*)<\/body>/.exec(readFileSync(join(root, 'index.html'), 'utf8'))![1].replace(/<script[\s\S]*?<\/script>/g, '');
    expect(body.replace(/\s+/g, ' ').trim()).toBe('<canvas id="boot"></canvas> <div id="app"></div>');
  });

  it('코드가 만드는 HTML 요소는 화면에 보이지 않는 넷뿐', () => {
    expect(hits(/createElement(?:NS)?\(\s*['"`]?([^'"`)]+)/g)).toEqual([
      'src/game/cloud.ts: script', // 구글 로그인 코드 받기
      'src/game/device.ts: a', // 그림 파일 저장
      'src/game/textInput.ts: canvas', // 글자 너비 재기
      'src/game/textInput.ts: input', // 휴대폰 자판 띄우기
    ]);
    expect(hits(/\badd\.dom\(/g)).toEqual(['src/game/textInput.ts: add.dom(']);
  });

  it('HTML 글·브라우저 기본 창을 쓰지 않는다', () => {
    expect(hits(/innerHTML|outerHTML|insertAdjacent\w+|document\.write|createFromHTML|createFromCache|showModal|text\/html|(?<![\w.])(?:alert|confirm)\(/g)).toEqual([]);
  });
});

describe('개인정보 처리방침 화면', () => {
  it('등록한 주소(privacy.html)에서만 바로 열린다', () => {
    expect(['/dice-board-rpg/privacy.html', '/dice-board-rpg/privacy'].map(isPrivacyPath)).toEqual([true, true]);
    expect(['/dice-board-rpg/', '/dice-board-rpg/index.html', '/privacy.html/x'].map(isPrivacyPath)).toEqual([false, false, false]);
    expect(existsSync(join(root, 'public/privacy.html'))).toBe(false);
  });

  it('여덟 절이 모두 있다', () => {
    expect(PRIVACY.slice(1).map((s) => Number(s.title[0]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const s of PRIVACY) expect(s.blocks.length).toBeGreaterThan(0);
  });
});
