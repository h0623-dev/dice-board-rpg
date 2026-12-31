import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));

describe('창 모양 하나로', () => {
  it('창 바탕을 네모로 직접 그리지 않고 panel.ts의 틀을 씀', () => {
    // 누름을 받는 금빛 테두리 네모 = 창 바탕. 칸을 고르는 작은 네모(선택이면 금빛)는 테두리 색이 정해져 있지 않아 걸리지 않음
    const flat = /\.rectangle\([^\n]*?\)(?:\.setOrigin\(0\))?\.setStrokeStyle\(\d, COLOR\.goldN\)\.setInteractive\(\)/;
    const bad = files('src/game').filter((f) => f.endsWith('.ts') && !f.endsWith('panel.ts') && flat.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });

  it('창을 여는 어두운 막은 누르면 닫히거나 고를 것이 있는 창뿐이라 화면 전체를 덮음', () => {
    const src = readFileSync('src/game/window.ts', 'utf8');
    expect(src).toContain('rectangle(0, 0, W, H, 0x000000, 0.62)');
    expect(src).toContain("shade.on('pointerdown', close)");
  });
});
