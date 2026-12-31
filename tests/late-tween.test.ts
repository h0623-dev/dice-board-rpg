import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../src/game');
const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));

describe('늦게 시작하는 움직임', () => {
  it('투명도의 from은 움직임이 시작될 때에야 먹으므로 delay와 함께 쓰지 않는다 (다 보였다가 사라졌다 다시 나옴)', () => {
    const bad = files.flatMap((f) =>
      readFileSync(join(root, f), 'utf8')
        .split('\n')
        .map((line, i) => [`${f}:${i + 1}`, line] as const)
        .filter(([, line]) => /alpha: \{ from: 0[,. ]/.test(line) && /\bdelay:/.test(line))
        .map(([at]) => at),
    );
    expect(bad).toEqual([]);
  });
});
