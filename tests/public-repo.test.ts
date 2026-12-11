import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scrubLocalPaths } from '../scripts/lib/manifest';

// 공개 저장소 (2026-12-10): 내 컴퓨터 경로·사용자 이름이 커밋되지 않게
const HOME_PATH = /[A-Za-z]:(?:\/|\\\\?)+Users(?:\/|\\\\?)+[^/\\"<>\s~]+|\/(?:Users|home)\/[^/"<>\s~]+/i;

describe('공개 저장소 안전', () => {
  it('scrubLocalPaths: 저장소 위치는 상대 경로로, 다른 사용자 홈 경로는 ~로', () => {
    const root = 'C:\\Users\\Someone\\Desktop\\game';
    const json = JSON.stringify({
      a: '[assets/x.png](<C:/Users/Someone/Desktop/game/assets/x.png>)',
      b: 'C:\\Users\\Someone\\Desktop\\game\\art\\refs\\y.jpg',
      c: '/C:/Users/Someone/Desktop/game/art/z.png',
      d: 'C:/Users/Someone/.codex/generated_images/1.png',
      e: '/home/someone/work/x.png',
      f: '1254x1254 → 512x512',
    });
    const out = JSON.parse(scrubLocalPaths(json, root));
    expect(out.a).toBe('[assets/x.png](<assets/x.png>)');
    expect(out.b).toBe('art\\refs\\y.jpg');
    expect(out.c).toBe('art/z.png');
    expect(out.d).toBe('~/.codex/generated_images/1.png');
    expect(out.e).toBe('~/work/x.png');
    expect(out.f).toBe('1254x1254 → 512x512');
    expect(JSON.stringify(out)).not.toMatch(/Someone/i);
  });

  it('그림 목록과 문서에 내 컴퓨터 경로가 없다', () => {
    for (const f of ['art/manifest.json', 'CLAUDE.md', 'AGENTS.md', 'README.md', 'art/STYLE_GUIDE.md', 'docs/game-design.md', 'docs/handoff.md']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(HOME_PATH);
    }
  });
});
