import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHAPTERS, CHESSMEN } from '../src/rules';

// 화면 파일은 Phaser를 부르므로 인물 표만 글로 읽음
const src = readFileSync(new URL('../src/game/chapterOpen.ts', import.meta.url), 'utf8');
const table = [...src.slice(src.indexOf('CHAPTER_CAST'), src.indexOf('};')).matchAll(/'([a-z-]+)': \[([^\]]+)\]/g)].map((m) => [m[1], [...m[2].matchAll(/'([a-z-]+)'/g)].map((x) => x[1])] as const);

describe('장 첫머리의 인물', () => {
  it('모든 장에 한 명이나 두 명이 있고, 다 있는 체스맨', () => {
    expect(new Map(table).size).toBe(Object.keys(CHAPTERS).length);
    for (const [map, cast] of table) {
      expect(CHAPTERS[map], map).toBeDefined();
      expect(cast.length === 1 || cast.length === 2, map).toBe(true);
      for (const id of cast) expect(CHESSMEN.some((c) => c.id === id), id).toBe(true);
    }
  });
});
