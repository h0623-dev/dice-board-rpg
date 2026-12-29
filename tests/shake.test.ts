import { describe, expect, it } from 'vitest';
import { ShakeMeter } from '../src/game/shake';

type V = [number, number, number];
const G: V = [0, 6.9, 6.9]; // 비스듬히 든 휴대폰의 중력

/** at(초) → 움직임(중력 뺌)을 hz로 재서 흔들기를 셈 */
function run(at: (s: number) => V, seconds: number, hz = 60, gravity: (s: number) => V = () => G) {
  const got = { rattles: 0, tosses: [] as number[] };
  let now = 0;
  const m = new ShakeMeter({ rattle: () => got.rattles++, toss: () => got.tosses.push(Math.round(now) / 1000) });
  for (let i = 0; i <= seconds * hz; i++) {
    const s = i / hz;
    now = s * 1000;
    const [a, g] = [at(s), gravity(s)];
    m.feed(a[0] + g[0], a[1] + g[1], a[2] + g[2], now);
  }
  return got;
}
/** 앞뒤로 흔들기: 1초에 n번, 세기 power */
const wave = (n: number, power: number, from: number, to: number) => (s: number): V => (s < from || s > to ? [0, 0, 0] : [Math.sin((s - from) * 2 * Math.PI * n) * power, 0, 0]);

describe('흔들어 굴리기', () => {
  it('흔들다 멈추면 한 번 던짐 (측정이 느린 기기에서도)', () => {
    for (const hz of [60, 100, 30, 20]) {
      const r = run(wave(4, 25, 0.5, 1.5), 3, hz);
      expect(r.tosses).toHaveLength(1);
      expect(r.tosses[0]).toBeGreaterThan(1.5);
      expect(r.tosses[0]).toBeLessThan(1.85);
      expect(r.rattles).toBeGreaterThanOrEqual(3);
    }
  });

  it('살살 흔들어도, 어느 쪽으로 흔들어도 알아봄', () => {
    expect(run(wave(3, 16, 0.5, 1.7), 3).tosses).toHaveLength(1);
    const circle = (s: number): V => (s < 0.5 || s > 1.6 ? [0, 0, 0] : [Math.cos(s * 24) * 20, Math.sin(s * 24) * 20, 0]);
    expect(run(circle, 3).tosses).toHaveLength(1);
  });

  it('걷기, 톡 치기, 휴대폰 뒤집기, 가만히 있기로는 굴러가지 않음', () => {
    expect(run(wave(2, 6, 0, 10), 10).tosses).toEqual([]);
    expect(run((s) => (s > 1 && s < 1.04 ? [30, 0, 0] : s >= 1.04 && s < 1.08 ? [-30, 0, 0] : [0, 0, 0]), 3).tosses).toEqual([]);
    expect(run(() => [0, 0, 0], 4, 60, (s) => { const a = Math.min(Math.PI, Math.max(0, (s - 1) * 8)); return [0, 9.8 * Math.sin(a), 9.8 * Math.cos(a)]; }).tosses).toEqual([]);
    expect(run(() => [0, 0, 0], 3)).toEqual({ rattles: 0, tosses: [] });
    // 한 번씩 띄엄띄엄 휙 움직인 것은 이어 세지 않음
    expect(run((s) => (s % 0.6 < 0.05 ? [s % 1.2 < 0.6 ? 20 : -20, 0, 0] : [0, 0, 0]), 6).tosses).toEqual([]);
  });

  it('계속 흔들면 한 번만 던지고, 손을 멈췄다 다시 흔들어야 또 던짐', () => {
    expect(run(wave(4, 25, 0.2, 8), 9).tosses).toHaveLength(1);
    const twice = (s: number): V => (s < 4 ? wave(4, 25, 0.5, 1.5)(s) : wave(4, 25, 4, 5)(s));
    expect(run(twice, 7).tosses).toHaveLength(2);
  });

  it('다른 앱에 다녀오면 처음부터 다시 셈', () => {
    const got: number[] = [];
    const m = new ShakeMeter({ toss: () => got.push(1) });
    let t = 0;
    for (; t < 500; t += 16) m.feed(Math.sin((t / 1000) * 25) * 25, 0, 9.8, t);
    for (t += 5000; t < 8000; t += 16) m.feed(0, 0, 9.8, t);
    expect(got).toEqual([]);
  });
});
