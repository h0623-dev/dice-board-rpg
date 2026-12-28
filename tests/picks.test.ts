import { describe, expect, it } from 'vitest';
import { needsPick, picksFor } from '../src/game/picks';
import { applyAction, botAction, createGame, legalActions, rollReach, sampleConfig, stepStops, tilesAhead, trapOdds, unitById, unitsOf, type Action, type GameState, type ItemId } from '../src/rules';

/** 이 행동으로 처음 멈추는 칸들 (갈림길이면 모든 길로) */
function landings(s: GameState, unit: string, first: Action): Set<string> {
  const out = new Set<string>();
  const walk = (at: GameState, a: Action) => {
    const r = applyAction(at, a);
    const moved = r.events.find((e) => e.type === 'move' && e.unit === unit);
    if (moved?.tile) return void out.add(moved.tile);
    const p = r.state.pending;
    if (p.kind === 'branch' && p.unit === unit) for (const tile of p.options) walk(r.state, { type: 'branch', tile });
  };
  walk(s, first);
  return out;
}

const where = (s: GameState) => (id: string) => {
  const [x, y] = s.map.tiles.find((t) => t.id === id)!.pos;
  return { x, y };
};

/** 봇끼리 두면서 차례 시작마다 이 카드를 쥐여 준 장면들 */
function* scenes(card: ItemId, seeds: number, every: number): Generator<{ s: GameState; player: number; list: Action[] }> {
  for (let seed = 1; seed <= seeds; seed++) {
    let s: GameState = createGame(sampleConfig(seed, 2 + (seed % 5))).state;
    for (let n = 0; n < 1500 && s.pending.kind !== 'over'; n++) {
      if (s.pending.kind === 'turn' && !s.turn.itemUsed && s.turn.number % every === 1) {
        const player = s.pending.player;
        const held = { ...s, players: s.players.map((p) => (p.id === player ? { ...p, hand: [card] } : p)) };
        const list = legalActions(held).filter((a) => a.type === 'item' && a.item === card);
        if (list.length) yield { s: held, player, list };
      }
      s = applyAction(s, botAction(s)).state;
    }
  }
}

describe('칸 고르기 미리보기', () => {
  it('강행군: 걸음마다 실제로 가 본 칸과 같음 (갈림길은 모든 길)', { timeout: 40000 }, () => {
    const seen = { fork: 0, early: 0, plain: 0 };
    for (const { s, list } of scenes('feather-leap', 12, 4)) {
      for (const id of new Set(list.map((a) => (a as { unit: string }).unit))) {
        const stops = stepStops(s, id, 12);
        for (const a of list) {
          if (a.type !== 'item' || a.unit !== id) continue;
          const mine = stops[a.steps! - 1];
          expect(new Set(mine.map((t) => t.tile)), `${id} ${a.steps}칸`).toEqual(landings(s, id, a));
          seen[mine.some((t) => t.walked < a.steps!) ? 'early' : mine.length > 1 ? 'fork' : 'plain'] += 1;
        }
      }
    }
    expect(Math.min(seen.fork, seen.early, seen.plain)).toBeGreaterThan(20);
  });

  it('단추: 막혀서 똑같아진 걸음은 빼고, 고르는 행동은 원래 목록 그대로', { timeout: 40000 }, () => {
    let dropped = 0;
    for (const card of ['feather-leap', 'step-tune'] as const) {
      for (const { s, list } of scenes(card, 6, 6)) {
        expect(needsPick(list)).toBe(true);
        for (const id of new Set(list.map((a) => (a as { unit: string }).unit))) {
          const own = list.filter((a) => a.type === 'item' && a.unit === id);
          const picks = picksFor(s, id, own, where(s));
          for (const p of picks) expect(own).toContain(p.action);
          const tiles = picks.filter((p) => !p.label.startsWith('뒤로')).flatMap((p) => p.tiles.map((t) => t.tile));
          expect(new Set(tiles).size).toBe(tiles.length);
          // 뺀 걸음은 남은 걸음 가운데 하나와 닿는 칸이 똑같음
          const kept = new Set(picks.map((p) => p.action));
          for (const a of own) {
            if (kept.has(a)) continue;
            dropped += 1;
            const key = (x: Action) => [...landings(s, id, x)].sort().join();
            expect(picks.some((p) => key(p.action) === key(a))).toBe(true);
          }
          // 뒤로: 실제로 물러난 칸
          for (const p of picks) {
            if (!p.label.startsWith('뒤로')) continue;
            const u = unitById(s, id);
            expect(p.tiles[0].tile).toBe(u.trail[u.trail.length - 1 + (p.action as { steps: number }).steps]);
          }
        }
      }
    }
    expect(dropped).toBeGreaterThan(5);
  });

  it('매설 화약·소집령: 실제로 놓은 뒤 굴림 확률과 같음, 안쪽 칸 번호가 글에 나오지 않음', { timeout: 40000 }, () => {
    let n = 0;
    for (const card of ['trap-bomb', 'summon-b'] as const) {
      for (const { s, player, list } of scenes(card, 5, 12)) {
        const id = (list[0] as { unit: string }).unit;
        const own = list.filter((a) => a.type === 'item' && a.unit === id);
        expect(needsPick(own)).toBe(true);
        const picks = picksFor(s, id, own, where(s));
        // 자리마다 단추 하나, 이름이 겹치지 않음
        expect(picks.length).toBe(own.length);
        for (const a of own) expect(picks.filter((p) => p.action === a).length).toBe(1);
        expect(new Set(picks.map((p) => p.label)).size).toBe(picks.length);
        for (const p of picks) {
          expect(`${p.label} ${p.sub} ${p.tiles[0].label}`).not.toMatch(/[a-z]/i);
          const tile = p.tiles[0].tile;
          const d = Number(/^\d+/.exec(p.label)![0]);
          const from = unitById(s, id).tile;
          expect(tilesAhead(s.map, from, d)).toContain(tile);
          expect(tilesAhead(s.map, from, d - 1)).not.toContain(tile);
          const after = applyAction(s, p.action).state;
          const odds = trapOdds(s, player, tile, card !== 'trap-bomb');
          let [foe, us] = [1, 1];
          for (const q of after.players) {
            const c = Math.max(...unitsOf(after, q.id).map((u) => rollReach(after, u.id).tiles.find((t) => t.tile === tile)?.chance ?? 0));
            if (q.alliance === after.players[player].alliance) us *= 1 - c;
            else foe *= 1 - c;
          }
          expect(odds.foe).toBeCloseTo(1 - foe, 9);
          expect(odds.us).toBeCloseTo(1 - us, 9);
          n += 1;
        }
      }
    }
    expect(n).toBeGreaterThan(50);
  });
});
