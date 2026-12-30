import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, distanceToGoal, MAPS, playerDistance, sampleConfig, type GameState } from '../src/rules';
import { lampLight, mixColor, nightLevel, NightClock, skyColor } from '../src/game/night';

function states(seed: number, map: (typeof MAPS)[number], n = 4): GameState[] {
  let s = createGame({ ...sampleConfig(seed, n), map }).state;
  const out = [s];
  while (s.pending.kind !== 'over') out.push((s = applyAction(s, botAction(s)).state));
  return out;
}
const games = MAPS.flatMap((m) => [1, 2, 3, 4].map((seed) => states(seed, m, 2 + (seed % 3))));
const parts = (c: number) => [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];

describe('긴 밤이 다가오는 판', () => {
  it('한낮에 시작해서, 누군가 탑에 닿을 때는 한밤', () => {
    for (const g of games) {
      expect(nightLevel(g[0])).toBe(0);
      for (const s of g) {
        expect(nightLevel(s)).toBeGreaterThanOrEqual(0);
        expect(nightLevel(s)).toBeLessThanOrEqual(1);
      }
      expect(nightLevel(g.at(-1)!)).toBe(1);
    }
  });

  it('맨 앞사람이 탑 가까이 가면 바퀴가 적어도 밤이 깊음', () => {
    for (const g of games) {
      for (const s of g) {
        const whole = distanceToGoal(s.map, s.map.start);
        const left = Math.min(...s.players.map((p) => playerDistance(s, p.id)));
        if (left <= whole * 0.15) expect(nightLevel(s)).toBe(1);
        else expect(nightLevel(s)).toBeGreaterThanOrEqual(1 - left / whole - 1e-9);
      }
    }
  });

  it('밤은 되돌아가지 않고, 앞 장면으로 돌아가면 다시 셈', () => {
    let slid = 0;
    for (const g of games) {
      const clock = new NightClock();
      let was = 0;
      for (const s of g) {
        const now = clock.at(s);
        expect(now).toBeGreaterThanOrEqual(was);
        if (nightLevel(s) < now) slid += 1;
        was = now;
      }
      expect(clock.at(g[0])).toBe(0);
    }
    // 맨 앞사람이 밀려난 장면이 시험에 실제로 들어 있음
    expect(slid).toBeGreaterThan(0);
  });

  it('하늘빛은 한낮에 그대로고, 끊김 없이 어두워지되 알아볼 만큼은 밝음', () => {
    expect(skyColor(0)).toBe(0xffffff);
    expect(skyColor(-1)).toBe(0xffffff);
    expect(skyColor(2)).toBe(skyColor(1));
    let was = parts(skyColor(0));
    let light = 255 * 3;
    for (let i = 1; i <= 200; i++) {
      const now = parts(skyColor(i / 200));
      now.forEach((v, k) => expect(Math.abs(v - was[k]), `${i}`).toBeLessThanOrEqual(5));
      const sum = now[0] + now[1] + now[2];
      expect(sum).toBeLessThanOrEqual(light + 1);
      [was, light] = [now, sum];
    }
    expect(Math.min(...was)).toBeGreaterThanOrEqual(0x40);
  });

  it('등불은 노을 뒤에 켜져 한밤에 가장 밝음', () => {
    expect([lampLight(0), lampLight(0.3), lampLight(1)]).toEqual([0, 0, 1]);
    expect(lampLight(0.6)).toBeGreaterThan(lampLight(0.5));
    expect([mixColor(0x102030, 0xffffff, 0), mixColor(0x102030, 0xffffff, 1)]).toEqual([0x102030, 0xffffff]);
  });
});
