import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, legalActions, reachPercent, rollReach, Rng, sampleConfig, sumOdds, unitById, type GameState } from '../src/rules';

/** 이 유닛을 한 번 굴려 멈추는 칸들: 갈림길이면 모든 길을 따라가 봄. 못 움직였으면 빈 묶음 */
function landings(s: GameState, unit: string, seed: number): Set<string> {
  const out = new Set<string>();
  const walk = (at: GameState, action: Parameters<typeof applyAction>[1]) => {
    const r = applyAction(at, action);
    const moved = r.events.find((e) => e.type === 'move' && e.unit === unit);
    if (moved?.tile) return void out.add(moved.tile);
    const p = r.state.pending;
    if (p.kind === 'branch' && p.unit === unit) for (const tile of p.options) walk(r.state, { type: 'branch', tile });
  };
  walk({ ...s, rng: new Rng(seed).state }, { type: 'roll', unit });
  return out;
}

describe('닿는 칸', () => {
  it('실제로 여러 번 굴려 본 것과 같은 칸, 비슷한 확률', { timeout: 40000 }, () => {
    const N = 200;
    const seen = { jail: 0, luck: 0, choice: 0, raider: 0, plain: 0 };
    for (let seed = 1; seed <= 16; seed++) {
      let s: GameState = createGame(sampleConfig(seed, 2 + (seed % 5))).state;
      const max = { jail: 1, luck: 1, choice: 1, raider: 1, plain: 1 };
      const had = { jail: 0, luck: 0, choice: 0, raider: 0, plain: 0 };
      for (let n = 0; n < 1500 && s.pending.kind !== 'over'; n++) {
        if (s.pending.kind === 'turn') {
          for (const a of legalActions(s)) {
            if (a.type !== 'roll') continue;
            const u = unitById(s, a.unit);
            const reach = rollReach(s, u.id);
            const kind = u.jail ? 'jail' : u.luck ? 'luck' : u.effects.some((e) => e.type === 'raider') ? 'raider' : reach.tiles.some((t) => t.choice) ? 'choice' : 'plain';
            if (had[kind] >= max[kind]) continue;
            had[kind] += 1;
            seen[kind] += 1;
            const hits = new Map<string, number>();
            for (let k = 0; k < N; k++) for (const id of landings(s, u.id, seed * 1000 + k)) hits.set(id, (hits.get(id) ?? 0) + 1);
            const odds = new Map(reach.tiles.map((t) => [t.tile, t.chance]));
            for (const [id, c] of hits) {
              expect(odds.has(id), `${kind} ${id}`).toBe(true);
              expect(Math.abs(odds.get(id)! - c / N), `${kind} ${id}`).toBeLessThan(0.14);
            }
            // 굴려 보니 한 번도 안 나온 칸은 드문 칸이어야 함
            for (const t of reach.tiles) if (!hits.has(t.tile)) expect(t.chance).toBeLessThan(0.04);
          }
        }
        s = applyAction(s, botAction(s)).state;
      }
    }
    expect(seen.plain).toBeGreaterThan(5);
    expect(seen.choice).toBeGreaterThan(5);
    expect(seen.jail).toBeGreaterThan(0);
    expect(seen.luck).toBeGreaterThan(0);
  });

  it('갈림길이 없으면 모두 더해 100%, 감옥이면 여섯에 한 번만 나감', () => {
    const s = createGame(sampleConfig(3, 2)).state;
    const u = s.units.find((x) => x.owner === (s.pending.kind === 'turn' ? s.pending.player : 0))!;
    const free = rollReach(s, u.id);
    const sum = (r: typeof free) => r.tiles.filter((t) => !t.choice).reduce((a, t) => a + t.chance, 0);
    if (free.tiles.every((t) => !t.choice)) expect(sum(free)).toBeCloseTo(1, 9);
    expect(free.stuck).toBe(0);
    const jailed = rollReach({ ...s, units: s.units.map((x) => (x.id === u.id ? { ...x, jail: 3 } : x)) }, u.id);
    expect(jailed.stuck).toBeCloseTo(5 / 6, 9);
    expect(jailed.tiles[0].chance).toBeCloseTo(free.tiles[0].chance / 6, 9);
  });

  it('도착 칸은 넘치는 눈도 모두 셈', () => {
    const s = createGame(sampleConfig(3, 2)).state;
    const u = s.units[0];
    const goal = s.map.tiles.find((t) => t.kind === 'goal')!.id;
    const before = s.map.tiles.find((t) => t.next.includes(goal))!.id;
    const near = rollReach({ ...s, keepers: s.keepers.filter((k) => k.tile !== goal), units: s.units.map((x) => (x.id === u.id ? { ...x, tile: before } : x)) }, u.id);
    expect(near.tiles.find((t) => t.tile === goal)!.chance).toBeCloseTo(1, 9);
  });

  it('눈의 합 확률과 글', () => {
    const two = sumOdds([1, 2, 3, 4], 2);
    expect(two.get(5)).toBeCloseTo(4 / 16, 9);
    expect([...two.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(reachPercent(0.0008)).toBe('1%↓');
    expect(reachPercent(1 / 6)).toBe('17%');
    expect(reachPercent(0.998)).toBe('99%');
    expect(reachPercent(1)).toBe('100%');
  });
});
