import { applyPostCard, battleDiffs, combatantFromKeeper, judgeBattle, otherSide, POST_CARDS, START_RETURN_DIFF, type BattleOutcome, type BattleRoll, type PostCard } from './battle';
import { keeper as keeperDef } from './data/keepers';
import { combatantForUnit, unitById, type GameState, type Target } from './game';
import type { ItemId, Side } from './types';

/** 졌을 때 이쪽이 겪는 일의 확률 (둘을 더하면 질 확률) */
export interface Fate {
  /** 출발점으로 돌아감 (수문장이면 쓰러져 사라짐) */
  start: number;
  /** 몇 칸 뒤로 물러남 */
  back: number;
  /** 물러날 때 평균 칸 수 (물러날 일이 없으면 0) */
  steps: number;
}

export interface Forecast {
  /** 공격 쪽이 이길 확률 */
  win: number;
  attacker: Fate;
  defender: Fate;
  /** 방어 쪽이 수문장 */
  keeper: boolean;
}

/** 물러날 수 있는 칸 수: 그보다 많이 밀리면 어차피 출발점 */
function room(s: GameState, unitId: string): number {
  return unitById(s, unitId).trail.length - 1;
}

/**
 * 싸움 미리 셈 [제안 2026-12-28]: 지금 이 상대와 싸우면 누가 얼마나 밀리나.
 * 엔진과 같은 셈으로 모든 눈을 따짐. 앞으로 낼 카드는 모르므로 넣지 않음
 */
export function forecastBattle(s: GameState, attackerId: string, target: Target, mirror: Record<Side, boolean> = { attacker: false, defender: false }): Forecast {
  const a = combatantForUnit(s, unitById(s, attackerId), 'attacker', mirror.attacker, '');
  const keeper = target.kind === 'keeper' ? s.keepers.find((k) => k.id === target.id) : null;
  if (target.kind === 'keeper' && !keeper) throw new Error(`없는 수문장: ${target.id}`);
  const d = keeper ? combatantFromKeeper(keeperDef(keeper.keeper)) : combatantForUnit(s, unitById(s, target.id), 'defender', mirror.defender, '');
  const rooms: Record<Side, number> = { attacker: room(s, attackerId), defender: keeper ? 0 : room(s, target.id) };
  const fate: Record<Side, Fate> = { attacker: { start: 0, back: 0, steps: 0 }, defender: { start: 0, back: 0, steps: 0 } };
  for (const [diff, p] of battleDiffs(a, d, s.attribute)) {
    const loser: Side = diff > 0 ? 'defender' : 'attacker';
    const n = Math.abs(diff);
    const f = fate[loser];
    if (n >= START_RETURN_DIFF || n >= rooms[loser]) f.start += p;
    else {
      f.back += p;
      f.steps += p * n;
    }
  }
  for (const f of [fate.attacker, fate.defender]) if (f.back > 0) f.steps /= f.back;
  return { win: Math.min(1, fate.defender.start + fate.defender.back), ...fate, keeper: !!keeper };
}

/** 굴린 뒤 카드를 내면(null이면 안 내면) 바뀌는 판정 */
export interface PostForecast {
  roll: BattleRoll;
  outcome: BattleOutcome;
  /** 카드가 듣는가 (안 내면 true) */
  applied: boolean;
  /** 진 쪽이 물러나는 칸 수. 출발점까지면 'start', 진 쪽이 없으면 null */
  back: number | 'start' | null;
  /** 방어 쪽이 수문장 (지면 물러나지 않고 쓰러짐) */
  keeper: boolean;
}

/** 전투 카드를 고를 때 미리 보기. 상대가 뒤이어 내는 카드는 모르므로 넣지 않음 */
export function forecastCard(s: GameState, card: ItemId | null): { pre: Forecast } | { post: PostForecast } | null {
  const p = s.pending;
  const b = s.battle;
  if (p.kind !== 'battle-card' || !b) return null;
  if (p.phase === 'pre') return { pre: forecastBattle(s, b.attacker, b.target, { ...b.mirror, [p.side]: b.mirror[p.side] || card === 'mirror-spear' }) };
  if (!b.roll || (card !== null && !(POST_CARDS as readonly ItemId[]).includes(card))) return null;
  const r = card === null ? { roll: b.roll, applied: true } : applyPostCard(b.roll, p.side, card as PostCard);
  const outcome = judgeBattle(r.roll);
  let back: PostForecast['back'] = null;
  if (outcome.kind === 'win') {
    const id = outcome.loser === 'attacker' ? b.attacker : b.target.kind === 'unit' ? b.target.id : null;
    back = id === null || outcome.loserToStart || outcome.diff >= room(s, id) ? 'start' : outcome.diff;
  }
  return { post: { roll: r.roll, outcome, applied: r.applied, back, keeper: b.target.kind === 'keeper' } };
}

/** 이쪽에서 본 싸움: 상대가 겪는 일과 내가 겪는 일 */
export function fateFor(f: Forecast, side: Side): { win: number; foe: Fate; me: Fate; foeKeeper: boolean } {
  return { win: side === 'attacker' ? f.win : 1 - f.win, foe: f[otherSide(side)], me: f[side], foeKeeper: f.keeper && side === 'attacker' };
}
