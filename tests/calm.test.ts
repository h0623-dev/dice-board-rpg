import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';
import { REST_AFTER, REST_FPS, SAVER_FPS, calmChoice, paceFor, setPace, type Loop } from '../src/game/calm';

const require = createRequire(import.meta.url);

/** 진짜 Phaser 시계를 가짜 화면 주기로 돌림 */
function clock(hz: number) {
  let next: ((t: number) => void) | null = null;
  let now = 0;
  const win = { performance: { now: () => now }, requestAnimationFrame: (f: (t: number) => void) => ((next = f), 1), cancelAnimationFrame: () => (next = null) };
  (globalThis as Record<string, unknown>).window = win;
  const TimeStep = require('phaser/src/core/TimeStep') as new (game: object, config: object) => Loop & { start(cb: (time: number, delta: number) => void): void };
  const loop = new TimeStep({}, {});
  const drawn: number[] = [];
  loop.start((_t, delta) => drawn.push(delta));
  /** ms 동안 돌려 그린 횟수와 흐른 시간의 합 */
  const run = (ms: number) => {
    drawn.length = 0;
    let k = 0;
    for (const end = now + ms; now < end; ) {
      // 화면 주기는 조금씩 들쭉날쭉함
      now += 1000 / hz + (k++ % 3 === 0 ? 0.4 : -0.2);
      const f = next!;
      next = null;
      f(now);
    }
    return { count: drawn.length / (ms / 1000), flown: drawn.reduce((a, b) => a + b, 0) / ms };
  };
  run(2000);
  return { loop, run };
}

describe('절전', () => {
  afterEach(() => void delete (globalThis as Record<string, unknown>).window);

  it('꺼 두면 제한 없음, 켜면 30번, 오래 만지지 않으면 12번', () => {
    expect(paceFor(false, 0)).toBe(0);
    expect(paceFor(false, 1e9)).toBe(0);
    expect(paceFor(true, 0)).toBe(SAVER_FPS);
    expect(paceFor(true, REST_AFTER - 1)).toBe(SAVER_FPS);
    expect(paceFor(true, REST_AFTER)).toBe(REST_FPS);
  });

  it.each([60, 90, 120, 144])('화면 주기 %i에서도 정한 횟수만큼 그리고, 게임 시간은 그대로 흐름', (hz) => {
    const { loop, run } = clock(hz);
    expect(run(4000).count).toBeGreaterThan(hz * 0.97);
    for (const fps of [SAVER_FPS, REST_FPS]) {
      setPace(loop, fps);
      run(500);
      const r = run(6000);
      expect(r.count, `${hz} → ${fps}`).toBeGreaterThan(fps * 0.9);
      expect(r.count, `${hz} → ${fps}`).toBeLessThan(fps * 1.1);
      expect(r.flown).toBeCloseTo(1, 1);
    }
    // 다시 끄면 처음처럼
    setPace(loop, 0);
    run(500);
    expect(run(4000).count).toBeGreaterThan(hz * 0.97);
  });
});

describe('움직임 줄이기', () => {
  it('고르지 않았으면 휴대폰 설정을 따르고, 골랐으면 고른 대로', () => {
    expect(calmChoice(null, true)).toBe(true);
    expect(calmChoice(null, false)).toBe(false);
    expect(calmChoice('0', true)).toBe(false);
    expect(calmChoice('1', false)).toBe(true);
  });

  it('끝없이 움직이거나 커지는 꾸밈과 화면 흔들림은 모두 이 설정을 봄', () => {
    const files = (readdirSync('src/game', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
    const loose = files.flatMap((f) =>
      readFileSync(`src/game/${f}`, 'utf8')
        .split('\n')
        .filter((l) => (/repeat: -1/.test(l) && /\b(x|y|scale\w*|angle)[:,]/.test(l)) || /cameras\.main\.(shake|flash)\(/.test(l))
        .filter((l) => !l.includes('calm()'))
        .map((l) => `${f}: ${l.trim()}`),
    );
    expect(loose).toEqual([]);
  });
});
