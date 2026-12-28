import { effectiveTeam, halts, moveOptionsForUnit, unitById, type GameState } from './game';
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

/**
 * 닿는 칸 [제안 2026-12-28]: 이 유닛이 지금 이동 주사위를 굴리면 어느 칸에 얼마나 자주 멈추나.
 * 엔진의 굴림·걸음과 같은 셈으로 모든 눈을 따짐 (칸 효과로 더 가거나 물러나기 전까지)
 */
export function rollReach(s: GameState, unitId: string): Reach {
  const u = unitById(s, unitId);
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
  const max = Math.max(...steps.keys());
  // 감옥 [원작]: 주사위 두 개가 같은 눈이어야 나와서 움직임
  const out = u.jail > 0 ? 1 / 6 : 1;
  /** 정확히 n칸 갔을 때 와 있을 수 있는 칸 → 갈림길을 지났나 (둘 다면 안 지난 쪽) */
  let front = new Map<TileId, boolean>([[u.tile, false]]);
  const found = new Map<TileId, ReachTile>();
  const land = (id: TileId, chance: number, choice: boolean) => {
    const had = found.get(id);
    if (had) {
      had.chance += chance;
      had.choice &&= choice;
    } else found.set(id, { tile: id, chance, choice });
  };
  const enter = (to: Map<TileId, boolean>, id: TileId, choice: boolean) => to.set(id, (to.get(id) ?? true) && choice);
  for (let n = 1; n <= max && front.size > 0; n++) {
    const left = [...steps].reduce((a, [t, p]) => (t >= n ? a + p : a), 0);
    const exact = steps.get(n) ?? 0;
    const next = new Map<TileId, boolean>();
    const stopped = new Map<TileId, boolean>();
    for (const [at, choice] of front) {
      const ways = tile(s.map, at).next;
      for (const id of ways) enter(halts(s, u, id) || tile(s.map, id).next.length === 0 ? stopped : next, id, choice || ways.length > 1);
    }
    // 지나갈 수 없는 칸은 닿기만 하면 멈춤. 길이가 다른 두 길로 닿으면 짧은 길이 긴 길의 눈을 모두 품으므로 한 번만 셈
    for (const [id, choice] of stopped) if (!found.has(id)) land(id, left * out, choice);
    if (exact > 0) for (const [id, choice] of next) land(id, exact * out, choice);
    front = next;
  }
  return { tiles: [...found.values()], min: Math.min(...steps.keys()), max, stuck: 1 - out };
}

/** 확률 글: 아주 드문 것도 0%로 적지 않고, 다 채우지 않은 것은 100%로 적지 않음 */
export function reachPercent(chance: number): string {
  if (chance > 0 && chance < 0.01) return '1%↓';
  return `${chance >= 1 - 1e-9 ? 100 : Math.min(99, Math.round(chance * 100))}%`;
}
