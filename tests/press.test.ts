import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]));

describe('손을 뗄 때 움직이는 누름', () => {
  // 창을 누르는 순간 닫으면, 손을 떼는 순간 뒤에 있던 것이 눌림. theme.ts의 onPress는 누르기 시작한 곳에서 뗐을 때만 움직임
  it("물체에 pointerup을 직접 달지 않고 onPress를 쓴다", () => {
    const bad = files('src/game')
      .filter((f) => !f.endsWith('theme.ts'))
      .flatMap((f) => readFileSync(f, 'utf8').split('\n').map((line, i) => [`${f}:${i + 1}`, line] as const))
      .filter(([, line]) => /\.on\('pointerup'/.test(line) && !/input\.on\(/.test(line) && !/\(last = null\)/.test(line))
      .map(([at, line]) => `${at} ${line.trim()}`);
    expect(bad).toEqual([]);
  });
});
