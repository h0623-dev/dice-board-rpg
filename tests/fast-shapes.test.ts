import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ GameObjects: {}, Renderer: {} }));
const { slim } = await import('../src/game/fastShapes');

const dot = (x: number, y: number, width = 2) => ({ x, y, width });
const arc = (r: number, n = 100) => Array.from({ length: n + 1 }, (_, i) => dot(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r));

describe('도형의 보이지 않는 조각 빼기', () => {
  it('원은 훨씬 적은 점으로, 어긋남은 0.1픽셀 안', () => {
    for (const r of [8, 14, 60, 300]) {
      const all = arc(r);
      const few = slim(all);
      expect(few.length).toBeLessThan(r < 20 ? 45 : 102);
      expect(few[0]).toBe(all[0]);
      expect(few.at(-1)).toBe(all.at(-1));
      // 남긴 점을 이은 줄에서 원래 점까지의 거리
      for (const p of all) {
        const near = Math.min(...few.slice(1).map((b, i) => {
          const a = few[i];
          const [dx, dy] = [b.x - a.x, b.y - a.y];
          const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
          return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
        }));
        expect(near).toBeLessThan(0.101);
      }
    }
  });

  it('모서리와 굵기가 바뀌는 점, 되돌아가는 점은 남김', () => {
    const box = [dot(0, 0), dot(50, 0), dot(100, 0), dot(100, 100), dot(0, 100), dot(0, 0)];
    expect(slim(box)).toEqual([dot(0, 0), dot(100, 0), dot(100, 100), dot(0, 100), dot(0, 0)]);
    const thick = [dot(0, 0), dot(10, 0), dot(20, 0, 6), dot(30, 0, 6), dot(40, 0, 6)];
    expect(slim(thick)).toContainEqual(dot(20, 0, 6));
    const back = [dot(0, 0), dot(50, 0), dot(100, 0), dot(50, 0), dot(20, 0)];
    expect(slim(back)).toContainEqual(dot(100, 0));
  });

  it('점이 적으면 그대로', () => {
    const line = [dot(0, 0), dot(1, 0), dot(2, 0)];
    expect(slim(line)).toBe(line);
  });
});
