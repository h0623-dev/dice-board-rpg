import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ GameObjects: {}, Renderer: {} }));
const { thin } = await import('../src/game/fastShapes');

const [ARC, BEGIN, CLOSE, RECT, LINE, MOVE, FILL_STYLE, FILL] = [0, 1, 2, 3, 4, 5, 7, 8];

/** LINE_TO로 바뀐 점들 */
const dots = (c: number[]) => {
  const out: [number, number][] = [];
  for (let i = 0; i < c.length; i += 3) {
    expect(c[i]).toBe(LINE);
    out.push([c[i + 1], c[i + 2]]);
  }
  return out;
};

describe('둥근 도형을 보이는 만큼만 나누기', () => {
  it('점은 훨씬 적고, 참 원에서 0.05픽셀 넘게 벗어나지 않음', () => {
    for (const r of [4, 14, 60, 260]) {
      const p = dots(thin([ARC, 10, 20, r, 0, Math.PI / 2, 0, 0]));
      expect(p.length).toBeLessThan(r < 20 ? 14 : 60);
      expect(p[0][0]).toBeCloseTo(10 + r);
      expect(p.at(-1)![0]).toBeCloseTo(10);
      expect(p.at(-1)![1]).toBeCloseTo(20 + r);
      for (let i = 1; i < p.length; i++) expect(r - Math.hypot((p[i][0] + p[i - 1][0]) / 2 - 10, (p[i][1] + p[i - 1][1]) / 2 - 20)).toBeLessThan(0.05);
    }
  });

  it('거꾸로 도는 것과 끝을 조금 더 도는 것도 같은 자리에서 끝남', () => {
    const back = dots(thin([ARC, 0, 0, 30, 0, Math.PI / 2, 1, 0]));
    // 거꾸로면 긴 쪽(270도)으로 돎
    expect(back[1][1]).toBeLessThan(0);
    expect(back.at(-1)![1]).toBeCloseTo(30);
    const over = dots(thin([ARC, 0, 0, 30, 0, Math.PI * 2, 0, 0.05]));
    expect(over.at(-2)![1]).toBeGreaterThan(0);
    expect(over.at(-1)![1]).toBeCloseTo(0);
  });

  it('다른 명령은 그대로 두고, 둥근 것이 없으면 받은 것을 그대로 돌려줌', () => {
    const plain = [FILL_STYLE, 0xffffff, 1, RECT, 0, 0, 5, 5];
    expect(thin(plain)).toBe(plain);
    const mixed = thin([FILL_STYLE, 0x0, 0.5, BEGIN, MOVE, 0, 0, ARC, 0, 0, 0.01, 0, 1, 0, 0, CLOSE, FILL]);
    expect(mixed.slice(0, 7)).toEqual([FILL_STYLE, 0x0, 0.5, BEGIN, MOVE, 0, 0]);
    expect(mixed.slice(-2)).toEqual([CLOSE, FILL]);
    // 모르는 명령이 섞이면 건드리지 않음
    const odd = [99, ARC, 0, 0, 5, 0, 1, 0, 0];
    expect(thin(odd)).toBe(odd);
  });

  it('Phaser의 명령 번호가 그대로인지 (꾸러미를 올릴 때 알 수 있게)', () => {
    const src = readFileSync('node_modules/phaser/src/gameobjects/graphics/Commands.js', 'utf8');
    for (const [name, n] of Object.entries({ ARC: 0, BEGIN_PATH: 1, CLOSE_PATH: 2, FILL_RECT: 3, LINE_TO: 4, MOVE_TO: 5, LINE_STYLE: 6, FILL_STYLE: 7, FILL_PATH: 8, STROKE_PATH: 9, FILL_TRIANGLE: 10, STROKE_TRIANGLE: 11, SAVE: 14, RESTORE: 15, TRANSLATE: 16, SCALE: 17, ROTATE: 18, GRADIENT_FILL_STYLE: 21, GRADIENT_LINE_STYLE: 22 })) expect(src).toMatch(new RegExp(`\\b${name}: ${n}\\b`));
  });
});
