import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { coast, flick, stretch, type Motion } from '../src/game/scroller';

const run = (m: Motion, max: number, dt: number, ms: number): Motion => {
  for (let t = 0; t < ms; t += dt) m = coast(m, max, dt);
  return m;
};

describe('목록 밀기', () => {
  it('손을 떼면 미끄러지다 멈추고, 화면 주사율이 달라도 같은 곳에 멈춤', () => {
    const at60 = run({ at: 100, v: 2 }, 9000, 1000 / 60, 4000);
    const at120 = run({ at: 100, v: 2 }, 9000, 1000 / 120, 4000);
    expect(at60.v).toBe(0);
    expect(at60.at).toBeGreaterThan(500);
    expect(Math.abs(at60.at - at120.at)).toBeLessThan(6);
  });

  it('끝을 넘어가면 딱 끝으로 돌아옴', () => {
    expect(run({ at: 980, v: 4 }, 1000, 16, 2500)).toEqual({ at: 1000, v: 0 });
    expect(run({ at: -90, v: 0 }, 1000, 16, 2500)).toEqual({ at: 0, v: 0 });
    // 짧은 목록도
    expect(run({ at: 60, v: 1 }, 0, 16, 2500)).toEqual({ at: 0, v: 0 });
  });

  it('끝을 넘겨 밀면 뻑뻑하고, 안쪽은 손가락 그대로', () => {
    expect(stretch(400, 1000)).toBe(400);
    expect(stretch(1100, 1000)).toBeGreaterThan(1000);
    expect(stretch(1100, 1000)).toBeLessThan(1050);
    expect(stretch(-9999, 1000)).toBeGreaterThan(-130);
  });

  it('멈췄다가 떼면 미끄러지지 않음', () => {
    const trail = [0, 16, 32, 48].map((t) => ({ t, y: 500 - t * 2 }));
    expect(flick(trail, 50)).toBeCloseTo(2);
    expect(flick(trail, 300)).toBe(0);
    expect(flick([{ t: 0, y: 0 }], 5)).toBe(0);
    // 느린 화면: 자리가 두 번만 옴
    expect(flick([{ t: 0, y: 500 }, { t: 120, y: 260 }], 130)).toBeCloseTo(2);
  });

  it('화면마다 따로 만들지 않고 모두 이것을 씀', () => {
    const own = readdirSync('src/game', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.endsWith('scroller.ts') && !f.endsWith('calm.ts') && readFileSync(`src/game/${f}`, 'utf8').includes("'wheel'"));
    expect(own).toEqual([]);
  });
});
