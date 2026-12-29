import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ GameObjects: {}, Scene: class {}, default: {} }));

const { SEAT_SHAPES } = await import('../src/game/seatMark');
const { PLAYER_COLORS, playerColor, playerSeat, usePlayerColors } = await import('../src/game/theme');

type P = { x: number; y: number };

const inside = (pts: readonly P[], x: number, y: number): boolean => {
  let on = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = [pts[i], pts[j]];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) on = !on;
  }
  return on;
};

/** 작은 지도에 그려지는 크기(점 10×10쯤)로 옮긴 모양 */
const pixels = (pts: readonly P[], n = 10): boolean[] => Array.from({ length: n * n }, (_, k) => inside(pts, (((k % n) + 0.5) / n) * 2.4 - 1.2, ((Math.floor(k / n) + 0.5) / n) * 2.4 - 1.2));

describe('자리 무늬', () => {
  it('자리 색마다 무늬가 하나씩, 여섯 명까지는 아주 작게 그려도 서로 다름', () => {
    expect(SEAT_SHAPES.length).toBe(PLAYER_COLORS.length);
    const drawn = SEAT_SHAPES.map((s) => pixels(s));
    for (const d of drawn) expect(d.filter(Boolean).length).toBeGreaterThan(10);
    for (let a = 0; a < 6; a++) {
      for (let b = a + 1; b < 6; b++) {
        const diff = drawn[a].filter((v, k) => v !== drawn[b][k]).length;
        expect(diff, `${a}번과 ${b}번`).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it('팀전이면 같은 편이 같은 색·같은 무늬, 다른 편은 다름', () => {
    usePlayerColors([0, 1, 0, 1]);
    expect(playerSeat(2)).toBe(playerSeat(0));
    expect(playerColor(2)).toBe(playerColor(0));
    expect(playerSeat(1)).not.toBe(playerSeat(0));
    usePlayerColors([0, 1, 2, 3, 4, 5]);
    expect(new Set([0, 1, 2, 3, 4, 5].map(playerSeat)).size).toBe(6);
  });
});
