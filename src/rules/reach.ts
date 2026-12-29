import { allied, effectiveTeam, halts, moveOptionsForUnit, unitById, unitsOf, type GameState, type UnitState } from './game';
import { tile, type TileId } from './map';
import { moveDiceFor, movementFromDice } from './movement';

export interface ReachTile {
  tile: TileId;
  /** 이번에 굴려 이 칸에 멈출 확률 0~1. 갈림길 뒤 칸은 그 길을 골랐을 때 */
  chance: number;
  /** 가는 길에 갈림길이 있어 길을 골라야 멈출 수 있음 */
  choice: boolean;
}

export interface Reach {
  /** 멈출 수 있는 칸 (가까운 칸부터) */
  tiles: ReachTile[];
  /** 나올 수 있는 가장 적은·많은 칸 수 */
  min: number;
  max: number;
  /** 감옥에서 못 나와 그대로 있을 확률 (감옥이 아니면 0) */
  stuck: number;
}

/** 굴린 눈의 합마다 확률 */
export function sumOdds(faces: readonly number[], count: number): Map<number, number> {
  let odds = new Map([[0, 1]]);
  for (let i = 0; i < count; i++) {
    const next = new Map<number, number>();
    for (const [sum, p] of odds) for (const f of faces) next.set(sum + f, (next.get(sum + f) ?? 0) + p / faces.length);
    odds = next;
  }
  return odds;
}

/** 이 유닛이 지금 이동 주사위를 굴리면 몇 칸을 얼마나 자주 가나 (감옥은 빼고) */
export function stepOdds(s: GameState, u: UnitState): Map<number, number> {
  const team = effectiveTeam(s, u);
  const opts = moveOptionsForUnit(s, u);
  const { count, sides } = moveDiceFor(team, opts.extraDice ?? 0);
  const half = sides / 2;
  const faces = Array.from({ length: sides }, (_, i) => i + 1).filter((f) => !opts.luck || (opts.luck === 'high' ? f > half : f <= half));
  const steps = new Map<number, number>();
  for (const [sum, p] of sumOdds(faces, count)) {
    const total = movementFromDice(team, [sum], sides, opts).total;
    steps.set(total, (steps.get(total) ?? 0) + p);
  }
  return steps;
}

interface Step {
  /** 정확히 이만큼 걸으면 와 있을 칸 → 갈림길을 지났나 (둘 다면 안 지난 쪽) */
  next: Map<TileId, boolean>;
  /** 이번 걸음에 닿았고 더 지나갈 수 없는 칸 (수문장·도착·약탈자가 만난 상대·길 끝) */
  stopped: Map<TileId, boolean>;
}

/** 한 걸음씩 앞으로 (엔진의 걸음 규칙과 같게). 갈림길에서는 모든 길로 */
function walk(s: GameState, u: UnitState, max: number): Step[] {
  const out: Step[] = [];
  let front = new Map<TileId, boolean>([[u.tile, false]]);
  const enter = (to: Map<TileId, boolean>, id: TileId, choice: boolean) => to.set(id, (to.get(id) ?? true) && choice);
  while (out.length < max && front.size > 0) {
    const next = new Map<TileId, boolean>();
    const stopped = new Map<TileId, boolean>();
    for (const [at, choice] of front) {
      const ways = tile(s.map, at).next;
      for (const id of ways) enter(halts(s, u, id) || tile(s.map, id).next.length === 0 ? stopped : next, id, choice || ways.length > 1);
    }
    out.push({ next, stopped });
    front = next;
  }
  return out;
}

export interface StepStop {
  tile: TileId;
  /** 가는 길에 갈림길이 있어 길을 골라야 멈출 수 있음 */
  choice: boolean;
  /** 실제로 걷는 칸 수 (수문장·도착 칸에 먼저 닿으면 고른 것보다 적음) */
  walked: number;
}

/**
 * 1~max칸을 골라 갈 때 저마다 멈추는 칸 [제안 2026-12-28] (「강행군」·「진형 정비」·걸음 어빌리티).
 * 갈림길을 지나면 길마다 하나씩. 칸 효과로 더 가거나 물러나기 전까지
 */
export function stepStops(s: GameState, unitId: string, max: number): StepStop[][] {
  const steps = walk(s, unitById(s, unitId), max);
  const halted = new Map<TileId, StepStop>();
  return Array.from({ length: max }, (_, i) => {
    const at = steps[i];
    if (at) for (const [id, choice] of at.stopped) if (!halted.has(id)) halted.set(id, { tile: id, choice, walked: i + 1 });
    const on = at ? [...at.next].map(([id, choice]): StepStop => ({ tile: id, choice, walked: i + 1 })) : [];
    return [...halted.values(), ...on];
  });
}

/**
 * 「매설 화약」·소집령을 at 칸에 놓으면, 다들 다음에 한 번씩 굴릴 때 그 칸에 멈출 확률 [제안 2026-12-28].
 * us = 나와 아군 가운데 누군가, foe = 상대 가운데 누군가. 말이 여럿인 사람은 가장 걸리기 쉬운 말로, 갈림길 뒤는 그 길을 고를 때로 셈.
 * 화약은 딱 멈춰야 걸리고, 그림자 군단은 지나갈 수 없어 닿기만 해도 걸림
 */
export function trapOdds(s: GameState, player: number, at: TileId, blocks: boolean): { foe: number; us: number } {
  const then = blocks ? { ...s, keepers: [...s.keepers, { id: '', keeper: '', tile: at }] } : s;
  const miss = { foe: 1, us: 1 };
  for (const p of s.players) {
    const caught = Math.max(0, ...unitsOf(s, p.id).map((u) => rollReach(then, u.id).tiles.find((t) => t.tile === at)?.chance ?? 0));
    miss[allied(s, p.id, player) ? 'us' : 'foe'] *= 1 - caught;
  }
  return { foe: 1 - miss.foe, us: 1 - miss.us };
}

/**
 * 닿는 칸 [제안 2026-12-28]: 이 유닛이 지금 이동 주사위를 굴리면 어느 칸에 얼마나 자주 멈추나.
 * 엔진의 굴림·걸음과 같은 셈으로 모든 눈을 따짐 (칸 효과로 더 가거나 물러나기 전까지)
 */
export function rollReach(s: GameState, unitId: string): Reach {
  const u = unitById(s, unitId);
  const steps = stepOdds(s, u);
  const max = Math.max(...steps.keys());
  // 감옥 [원작]: 주사위 두 개가 같은 눈이어야 나와서 움직임
  const out = u.jail > 0 ? 1 / 6 : 1;
  const found = new Map<TileId, ReachTile>();
  const land = (id: TileId, chance: number, choice: boolean) => {
    const had = found.get(id);
    if (had) {
      had.chance += chance;
      had.choice &&= choice;
    } else found.set(id, { tile: id, chance, choice });
  };
  walk(s, u, max).forEach(({ next, stopped }, i) => {
    const n = i + 1;
    const left = [...steps].reduce((a, [t, p]) => (t >= n ? a + p : a), 0);
    const exact = steps.get(n) ?? 0;
    // 지나갈 수 없는 칸은 닿기만 하면 멈춤. 길이가 다른 두 길로 닿으면 짧은 길이 긴 길의 눈을 모두 품으므로 한 번만 셈
    for (const [id, choice] of stopped) if (!found.has(id)) land(id, left * out, choice);
    if (exact > 0) for (const [id, choice] of next) land(id, exact * out, choice);
  });
  return { tiles: [...found.values()], min: Math.min(...steps.keys()), max, stuck: 1 - out };
}

/** 확률 글: 아주 드문 것도 0%로 적지 않고, 다 채우지 않은 것은 100%로 적지 않음 */
export function reachPercent(chance: number): string {
  if (chance > 0 && chance < 0.01) return '1%↓';
  return `${chance >= 1 - 1e-9 ? 100 : Math.min(99, Math.round(chance * 100))}%`;
}
