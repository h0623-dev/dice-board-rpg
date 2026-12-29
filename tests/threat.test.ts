import { describe, expect, it } from 'vitest';
import { dangerLevel, dangerLines, peekText } from '../src/game/advice';
import { applyAction, botAction, createGame, kindAt, MAPS, rollReach, Rng, sampleConfig, tilesAhead, unitById, unitDanger, unitsOf, type Action, type GameState, type UnitEffect, type UnitState } from '../src/rules';

/** 한 번 굴려서 target과 싸울 수 있게 되는가 (갈림길은 모든 길을 가 봄) */
function strikesBy(s: GameState, unit: string, target: string, seed: number): boolean {
  const walk = (at: GameState, action: Action): boolean => {
    const r = applyAction(at, action);
    if (r.events.some((e) => e.type === 'battle-start' && e.target?.id === target)) return true;
    const p = r.state.pending;
    if (p.kind === 'attack' && p.unit === unit) return p.targets.some((t) => t.id === target);
    return p.kind === 'branch' && p.unit === unit && p.options.some((tile) => walk(r.state, { type: 'branch', tile }));
  };
  return walk({ ...s, rng: new Rng(seed).state }, { type: 'roll', unit });
}

/** 이 말의 주인 차례가 막 시작된 것처럼 */
function turnOf(s: GameState, u: UnitState): GameState {
  return { ...s, turn: { ...s.turn, index: s.order.indexOf(u.owner), rolled: false, itemUsed: false, abilityUsed: false }, pending: { kind: 'turn', player: u.owner }, battle: null, motion: null };
}

const put = (s: GameState, id: string, more: Partial<UnitState>): GameState => ({ ...s, units: s.units.map((x) => (x.id === id ? { ...x, ...more } : x)) });

/** 봇끼리 n수 둔 장면 */
function scene(seed: number, n: number, map = MAPS[seed % MAPS.length], players = 3): GameState {
  let s = createGame({ ...sampleConfig(seed, players), map }).state;
  for (let i = 0; i < n && s.pending.kind !== 'over'; i++) s = applyAction(s, botAction(s)).state;
  return s;
}

/** 셈한 확률과 n번 굴려 본 것이 맞나. 셈한 확률을 돌려줌 */
function compare(s: GameState, attacker: string, target: string, name: string, n: number): number {
  const at = unitById(s, target).tile;
  const hit = unitDanger(s, target).threats.find((t) => t.unit === attacker)?.hit ?? 0;
  const from = turnOf(s, unitById(s, attacker));
  let c = 0;
  for (let k = 0; k < n; k++) if (strikesBy(from, attacker, target, 1000 + k)) c += 1;
  const why = `${name} ${s.map.id} ${kindAt(s, at)} 셈 ${hit.toFixed(3)} 실제 ${(c / n).toFixed(3)}`;
  expect(Math.abs(c / n - hit), why).toBeLessThan(4.2 * Math.sqrt(Math.max(hit * (1 - hit), 0.004) / n) + 0.004);
  return hit;
}

describe('노려질 위험', () => {
  it('실제로 여러 번 굴려 본 것과 비슷한 확률', { timeout: 40000 }, () => {
    const rng = new Rng(77);
    const seen = new Map<string, number>();
    let hot = 0;
    for (let seed = 1; seed <= 66; seed++) {
      let s = scene(seed, 14 + (seed % 9));
      if (s.pending.kind === 'over') continue;
      const o = rng.pick(s.units.filter((u) => u.tile !== s.map.start));
      const foes = s.units.filter((u) => s.players[u.owner].alliance !== s.players[o?.owner ?? 0].alliance);
      if (!o || !foes.length) continue;
      // 노려질 말을 앞쪽 가까운 칸으로 옮기고, 효과를 번갈아 붙여 봄
      const spots = tilesAhead(s.map, o.tile, rng.int(2, 9));
      if (!spots.length) continue;
      const u = rng.pick(foes);
      const tile = rng.pick(spots);
      const extra = (['none', 'raider', 'gatekeeper', 'truce', 'jail', 'luck'] as const)[seed % 6];
      const effect = (type: 'raider' | 'gatekeeper'): UnitEffect => ({ type, turns: 3, tick: 'start' }) as UnitEffect;
      s = put(s, u.id, { tile, trail: [s.map.start, tile], effects: extra === 'gatekeeper' ? [effect('gatekeeper')] : [] });
      s = put(s, o.id, { jail: extra === 'jail' ? 2 : 0, luck: extra === 'luck' ? 'high' : null, effects: extra === 'raider' ? [effect('raider')] : [] });
      if (extra === 'truce' || extra === 'gatekeeper') s = { ...s, players: s.players.map((p) => (p.id === o.owner ? { ...p, effects: [{ type: 'truce', turns: 2, tick: 'start' }] } : p)) };
      const hit = compare(s, o.id, u.id, `${seed} ${extra}`, 180);
      if (hit > 0) {
        hot += 1;
        seen.set(extra, (seen.get(extra) ?? 0) + 1);
      }
    }
    expect(hot).toBeGreaterThan(22);
    for (const k of ['none', 'raider', 'gatekeeper', 'jail', 'luck']) expect(seen.get(k) ?? 0, k).toBeGreaterThan(1);
    // 휴전 깃발을 든 상대는 (문지기를 만나지 않으면) 싸우지 않음
    expect(seen.has('truce')).toBe(false);
  });

  it('질주와 관문을 거쳐 닿는 것, 갈림길·수수께끼 칸에 선 말도 맞게', { timeout: 40000 }, () => {
    const seen = new Map<string, number>();
    for (const map of MAPS) {
      const s = scene(3, 0, map, 2);
      const [o, u] = [s.units.find((x) => x.owner === 0)!, s.units.find((x) => x.owner === 1)!];
      for (const kind of ['dash3', 'dash4', 'gate-green', 'gate-yellow', 'gate-blue', 'crossroads', 'mystery', 'whim'] as const) {
        const via = map.tiles.find((t) => t.kind === kind && !s.keepers.some((k) => k.tile === t.id));
        if (!via) continue;
        const to = kind === 'dash3' ? tilesAhead(map, via.id, 3)[0] : kind === 'dash4' ? tilesAhead(map, via.id, 4)[0] : (via.warpTo ?? via.id);
        const back = map.tiles.find((t) => t.id !== to && tilesAhead(map, t.id, 6).includes(via.id));
        if (!to || !back || kindAt(s, to) === 'goal' || to === map.start) continue;
        // 수문장이 길을 막지 않게 치우고
        const at = put(put({ ...s, keepers: [] }, o.id, { tile: back.id, trail: [map.start, back.id] }), u.id, { tile: to, trail: [map.start, to] });
        if (compare(at, o.id, u.id, kind, 220) > 0) seen.set(kind, (seen.get(kind) ?? 0) + 1);
      }
    }
    for (const k of ['dash3', 'dash4', 'gate-green', 'crossroads', 'mystery']) expect(seen.get(k) ?? 0, k).toBeGreaterThan(0);
  });

  it('아군과 전투 없음 방은 위험이 없고, 출발 칸도 안전', () => {
    let n = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = scene(seed, 20, MAPS[seed % MAPS.length], 4);
      if (s.pending.kind === 'over') continue;
      const team = { ...s, players: s.players.map((p) => ({ ...p, alliance: p.id % 2 })) };
      for (const u of s.units) {
        for (const t of unitDanger(team, u.id).threats) expect(t.player % 2).not.toBe(u.owner % 2);
        expect(unitDanger({ ...s, noBattle: true }, u.id)).toEqual({ threats: [], total: 0 });
        if (u.tile === s.map.start) expect(unitDanger(s, u.id).total).toBe(0);
        n += unitDanger(team, u.id).threats.length;
      }
    }
    expect(n).toBeGreaterThan(5);
  });

  it('모두 더한 위험은 사람마다 가장 잘 닿는 말로 셈하고, 잘 닿는 것부터 늘어놓음', () => {
    for (let seed = 1; seed <= 14; seed++) {
      const s = scene(seed, 24, undefined, 4);
      if (s.pending.kind === 'over') continue;
      for (const u of s.units) {
        const d = unitDanger(s, u.id);
        const hits = d.threats.map((t) => t.hit);
        expect(hits).toEqual([...hits].sort((a, b) => b - a));
        const best = s.players.map((p) => Math.max(0, ...d.threats.filter((t) => t.player === p.id).map((t) => t.hit)));
        expect(d.total).toBeCloseTo(1 - best.reduce((a, x) => a * (1 - x), 1), 9);
        for (const t of d.threats) {
          expect(unitsOf(s, t.player).some((x) => x.id === t.unit)).toBe(true);
          expect(t.lose).toBeGreaterThanOrEqual(0);
          expect(t.lose).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

describe('위험 글', () => {
  it('높고 낮음을 글로 적고, 자리가 모자라면 나머지는 몇 팀인지만. 한국어로', () => {
    expect([0, 0.05, 0.12, 0.29, 0.3, 1].map(dangerLevel)).toEqual(['없음', '낮음', '보통', '보통', '높음', '높음']);
    let cut = 0;
    for (let seed = 1; seed <= 14; seed++) {
      const s = scene(seed, 22, undefined, 4);
      if (s.pending.kind === 'over') continue;
      for (const u of s.units) {
        const d = unitDanger(s, u.id);
        const lines = dangerLines(s, d, 3);
        expect(lines.length).toBe(Math.min(3, d.threats.length));
        if (d.threats.length > 3) {
          cut += 1;
          expect(lines[2].name).toContain(`${d.threats.length - 2}팀`);
        }
        for (const l of [...lines.map((x) => x.name + x.odds), peekText(s, u.id, rollReach(s, u.id))]) expect(l).not.toMatch(/[a-z]/i);
      }
    }
    expect(cut).toBeGreaterThan(0);
  });
});
