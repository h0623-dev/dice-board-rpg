import { describe, expect, it } from 'vitest';
import { portraitLayout, thumbLayout, type Rect } from '../src/game/layout';

const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe('굴리기 자리', () => {
  it('오른쪽이든 왼쪽이든 판 안에 있고 서로 겹치지 않으며, 폰에서 누를 만한 크기', () => {
    for (const H of [1280, 1440, 1600])
      for (const players of [2, 4, 6])
        for (const left of [false, true]) {
          const board = portraitLayout(H, players).board;
          const spots = Object.values(thumbLayout(board, left));
          for (const [i, a] of spots.entries()) {
            expect(a.x).toBeGreaterThanOrEqual(board.x);
            expect(a.x + a.w).toBeLessThanOrEqual(board.x + board.w);
            expect(a.y).toBeGreaterThan(board.y + board.h / 2 - 60);
            expect(a.y + a.h).toBeLessThanOrEqual(board.y + board.h - 40);
            expect(Math.min(a.w, a.h)).toBeGreaterThanOrEqual(44);
            for (const b of spots.slice(i + 1)) expect(apart(a, b)).toBe(true);
          }
        }
  });

  it('왼쪽은 오른쪽을 그대로 뒤집은 모양: 북은 왼쪽, 전체 지도는 오른쪽 구석', () => {
    const board = portraitLayout(1280, 4).board;
    const [r, l] = [thumbLayout(board, false), thumbLayout(board, true)];
    for (const k of ['drum', 'mini', 'zoom', 'reach', 'next'] as const) {
      expect([l[k].y, l[k].w, l[k].h]).toEqual([r[k].y, r[k].w, r[k].h]);
      expect(l[k].x + l[k].w / 2 + r[k].x + r[k].w / 2).toBe(board.x * 2 + board.w);
    }
    expect(r.drum.x).toBeGreaterThan(board.w / 2);
    expect(l.drum.x + l.drum.w).toBeLessThan(board.w / 2);
    expect(l.mini.x).toBeGreaterThan(board.w / 2);
  });
});
