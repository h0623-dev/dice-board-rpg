import { describe, expect, it } from 'vitest';
import { ALWAYS_ON, LENS_ZOOM, lensView, nextLensSide } from '../src/game/lens';

describe('돋보기', () => {
  it('어디를 눌러도 돋보기와 크게 볼 자리가 화면 안에 있고 서로 겹치지 않음', () => {
    for (const H of [1280, 1440, 1600])
      for (let x = 0; x <= 720; x += 24)
        for (let y = 0; y <= H; y += 16) {
          const { spot, box } = lensView(x, y, 720, H);
          for (const r of [spot, box]) {
            expect(r.x).toBeGreaterThanOrEqual(0);
            expect(r.y).toBeGreaterThanOrEqual(0);
            expect(r.x + r.w).toBeLessThanOrEqual(720);
            expect(r.y + r.h).toBeLessThanOrEqual(H);
          }
          expect(box.y + box.h <= spot.y || spot.y + spot.h <= box.y).toBe(true);
          // 누른 곳이 크게 볼 자리 안에
          expect(x >= spot.x && x <= spot.x + spot.w && y >= spot.y && y <= spot.y + spot.h).toBe(true);
          expect([spot.w * LENS_ZOOM, spot.h * LENS_ZOOM]).toEqual([box.w, box.h]);
        }
  });

  it('손가락 위에, 자리가 없으면 아래에', () => {
    const low = lensView(360, 900, 720, 1280);
    expect(low.box.y).toBeLessThan(low.spot.y);
    const high = lensView(360, 100, 720, 1280);
    expect(high.box.y).toBeGreaterThan(high.spot.y);
  });

  it('누를 때마다 끔 → 오른쪽 → 왼쪽 → 끔', () => {
    expect(nextLensSide('off')).toBe('right');
    expect(nextLensSide('right')).toBe('left');
    expect(nextLensSide('left')).toBe('off');
    expect(ALWAYS_ON.has('lens') && ALWAYS_ON.has('rotate')).toBe(true);
  });
});
