// 인연 이야기 [제안 2026-12-29]: 사연 있는 두 체스맨이 판에서 만나면 이야기가 열림. 규칙에는 영향 없음
import { BONDS, type Bond } from './data/bonds';
import { applyAction } from './game/engine';
import { createGame, type GameConfig } from './game/setup';
import type { Action } from './game/state';

/** 열린 이야기 (인연 id → 0 새 이야기, 1 읽음) */
export type BondLog = Record<string, 0 | 1>;

export const bondById = (id: string): Bond | undefined => BONDS.find((b) => b.id === id);

/** 이 체스맨이 나오는 이야기 */
export const bondsOf = (chessman: string): Bond[] => BONDS.filter((b) => b.pair.includes(chessman));

/** 서로 다른 쪽의 두 체스맨 목록에 인연이 있으면 그 인연과, a 쪽에 있는 사람 (pair 순서) */
export function bondBetween(a: readonly string[], b: readonly string[]): { bond: Bond; aSide: 0 | 1 } | null {
  for (const bond of BONDS) {
    const [x, y] = bond.pair;
    if (a.includes(x) && b.includes(y)) return { bond, aSide: 0 };
    if (a.includes(y) && b.includes(x)) return { bond, aSide: 1 };
  }
  return null;
}

/** 이 판에서 만난 인연: 내 한 편성에 둘이 함께 있었거나, 내 체스맨과 다른 사람의 체스맨이 싸웠음 */
export function bondsMet(config: GameConfig, actions: readonly Action[], mine: readonly number[]): string[] {
  const met = new Set<string>();
  const both = (a: readonly string[], b: readonly string[]) => {
    for (const { id, pair: [x, y] } of BONDS) if ((a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x))) met.add(id);
  };
  for (const p of mine) {
    const team = config.players[p]?.units.flatMap((u) => u.members.map((m) => m.chessman)) ?? [];
    both(team, team);
  }
  let state = createGame(config).state;
  for (const a of actions) {
    if (state.pending.kind === 'over') break;
    const before = state;
    const r = applyAction(state, a);
    state = r.state;
    for (const e of r.events) {
      if (e.type !== 'battle-start' || e.target?.kind !== 'unit') continue;
      const target = e.target.id;
      const find = (id?: string) => before.units.find((u) => u.id === id) ?? r.state.units.find((u) => u.id === id);
      const [atk, def] = [find(e.unit), find(target)];
      if (!atk || !def || !(mine.includes(atk.owner) || mine.includes(def.owner))) continue;
      both(atk.members.map((m) => m.chessman), def.members.map((m) => m.chessman));
    }
  }
  return BONDS.filter((b) => met.has(b.id)).map((b) => b.id);
}

/** 만난 인연을 더함. fresh = 이번에 처음 열린 이야기 */
export function addBonds(log: BondLog | undefined, met: readonly string[]): { log: BondLog; fresh: Bond[] } {
  const fresh = BONDS.filter((b) => met.includes(b.id) && log?.[b.id] === undefined);
  return { log: { ...log, ...Object.fromEntries(fresh.map((b) => [b.id, 0 as const])) }, fresh };
}

/** 읽음 표시 (열리지 않은 이야기는 그대로) */
export function readBond(log: BondLog | undefined, id: string): BondLog {
  return log?.[id] === undefined ? { ...log } : { ...log, [id]: 1 };
}

export function parseBonds(v: unknown): BondLog | null {
  if (!v || typeof v !== 'object') return null;
  const out: BondLog = {};
  for (const { id } of BONDS) {
    const n = (v as Record<string, unknown>)[id];
    if (n === 0 || n === 1) out[id] = n;
  }
  return Object.keys(out).length ? out : null;
}
