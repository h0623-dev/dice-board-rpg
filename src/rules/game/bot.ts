import { attackAttributeBonus, defenseAttributeBonus } from '../attribute';
import { applyPostCard, judgeBattle, otherSide, type Combatant, type PostCard } from '../battle';
import { distanceToGoal } from '../map';
import type { Side } from '../types';
import { legalActions } from './legal';
import { currentPlayer, unitById, unitDistance, unitsOf } from './query';
import type { Action, GameState, UnitState } from './state';
import { combatantForUnit } from './stats';

/**
 * 규칙 엔진 확인용 단순 봇 (M3에서 제대로 만든다).
 * 늘 legalActions() 안에서 고르므로 규칙을 어기지 않는다.
 */
export function botAction(s: GameState): Action {
  const legal = legalActions(s);
  if (legal.length === 0) throw new Error('할 수 있는 행동이 없습니다');
  const p = s.pending;
  switch (p.kind) {
    case 'branch':
      return [...legal].sort((a, b) => dist(s, a) - dist(s, b))[0];
    case 'attack':
      return chooseTarget(s, p.unit, legal);
    case 'battle-card':
      return chooseCard(s, p.side, p.phase, legal);
    case 'turn':
      return chooseTurn(s, legal);
    case 'over':
      throw new Error('끝난 게임입니다');
  }
}

function dist(s: GameState, a: Action): number {
  return a.type === 'branch' ? distanceToGoal(s.map, a.tile) : 0;
}

/** 주사위 평균으로 어림한 최종값 */
export function expected(c: Combatant, side: Side, s: GameState): number {
  if (c.fixedTotal !== null) return c.fixedTotal;
  const attr = side === 'attacker' ? attackAttributeBonus(s.attribute, c.slotAttribute) : defenseAttributeBonus(s.attribute, c.slotAttribute);
  return Math.max(1, c.dice + c.extraDice) * 3.5 + c.intellect + c.flatBonus + attr;
}

function chooseTarget(s: GameState, unitId: string, legal: Action[]): Action {
  const me = unitById(s, unitId);
  const myAtk = expected(combatantForUnit(s, me, 'attacker', false, ''), 'attacker', s);
  let best: Action | null = null;
  let bestScore = 0;
  for (const a of legal) {
    if (a.type !== 'attack' || !a.target || a.target.kind !== 'unit') continue;
    const o = unitById(s, a.target.id);
    const def = expected(combatantForUnit(s, o, 'defender', false, ''), 'defender', s);
    // 이길 만하거나, 상대가 나보다 앞서 있으면 공격
    const score = myAtk - def + (unitDistance(s, o) < unitDistance(s, me) ? 3 : 0);
    if (score >= 0 && (best === null || score > bestScore)) {
      best = a;
      bestScore = score;
    }
  }
  return best ?? { type: 'attack', target: null };
}

function chooseCard(s: GameState, side: Side, phase: 'pre' | 'post', legal: Action[]): Action {
  const pass: Action = { type: 'card', item: null };
  const b = s.battle;
  if (!b) return pass;
  if (phase === 'pre') return legal.find((a) => a.type === 'card' && a.item === 'mirror-spear') ?? pass;
  const roll = b.roll!;
  if (roll[side].total > roll[otherSide(side)].total) return pass;
  const me = side === 'attacker' ? unitById(s, b.attacker) : b.target.kind === 'unit' ? unitById(s, b.target.id) : null;
  const opp = side === 'attacker' ? (b.target.kind === 'unit' ? unitById(s, b.target.id) : null) : unitById(s, b.attacker);
  let best = pass;
  let bestScore = 0;
  for (const a of legal) {
    if (a.type !== 'card' || !a.item) continue;
    const out = judgeBattle(applyPostCard(roll, side, a.item as PostCard).roll);
    let score = 0;
    if (out.kind === 'win' && out.winner === side) score = 3;
    else if (out.kind === 'void') score = 2;
    else if (out.kind === 'mutual-ruin') {
      const lossDiff = Math.abs(roll.attacker.total - roll.defender.total);
      const oppAhead = opp && me ? unitDistance(s, opp) < unitDistance(s, me) : !opp;
      score = lossDiff >= 7 && oppAhead ? 1 : 0;
    }
    if (score > bestScore) {
      best = a;
      bestScore = score;
    }
  }
  return best;
}

export function leadUnit(s: GameState, units: UnitState[]): UnitState {
  return [...units].sort((a, b) => unitDistance(s, a) - unitDistance(s, b))[0];
}

function chooseTurn(s: GameState, legal: Action[]): Action {
  const pid = currentPlayer(s);
  const mine = unitsOf(s, pid);
  const lead = leadUnit(s, mine);
  const others = s.units.filter((u) => u.owner !== pid);

  // 1. 어빌리티: 이동형은 최대 칸 수로
  const abilities = legal.filter((a) => a.type === 'ability');
  if (abilities.length > 0) {
    return [...abilities].sort((a, b) => (b.type === 'ability' ? (b.steps ?? 0) : 0) - (a.type === 'ability' ? (a.steps ?? 0) : 0))[0];
  }

  // 2. 아이템
  const items = legal.filter((a): a is Extract<Action, { type: 'item' }> => a.type === 'item');
  const find = (pred: (a: Extract<Action, { type: 'item' }>) => boolean) => items.find(pred);
  const avgGauge = mine.flatMap((u) => u.members).reduce((sum, m, _, all) => sum + m.gauge / all.length, 0);
  const oppGauge = Math.max(0, ...others.flatMap((u) => u.members.map((m) => m.gauge)));
  const behind = others.some((o) => unitDistance(s, o) > unitDistance(s, lead));
  const ahead = others.every((o) => unitDistance(s, o) > unitDistance(s, lead));
  const pick =
    find((a) => a.item === 'feather-leap' && a.unit === lead.id && a.steps === 12) ??
    find((a) => a.item === 'curse-seal' && mine.some((u) => u.id === a.unit && (u.jail > 0 || u.luck === 'low'))) ??
    find((a) => a.item === 'gale-boots') ??
    find((a) => a.item === 'sage-ring') ??
    (avgGauge < 50 ? find((a) => a.item === 'charge-50' || a.item === 'charge-25') : undefined) ??
    (oppGauge >= 50 ? find((a) => a.item === 'disrupt-50' || a.item === 'disrupt-25') : undefined) ??
    (ahead ? find((a) => a.item === 'truce-flag') : undefined) ??
    (behind ? nearestBomb(s, lead, items) : undefined) ??
    find((a) => a.item === 'step-tune' && a.unit === lead.id && a.steps === 4);
  if (pick) return pick;

  // 3. 이동: 감옥에 없는 유닛 중 가장 앞선 유닛
  const free = mine.filter((u) => u.jail === 0);
  const mover = leadUnit(s, free.length > 0 ? free : mine);
  return { type: 'roll', unit: mover.id };
}

/** 바로 앞 칸에 폭탄: 나는 지나가고 뒤따라오는 상대가 걸리기를 노림. 수문장은 나도 막히므로 봇은 소환하지 않음 */
function nearestBomb(s: GameState, lead: UnitState, items: Extract<Action, { type: 'item' }>[]) {
  const bombs = items.filter((a) => a.item === 'trap-bomb' && a.unit === lead.id && a.tile);
  return [...bombs].sort((a, b) => distanceToGoal(s.map, b.tile!) - distanceToGoal(s.map, a.tile!))[0];
}

/**
 * 턴 제한 시간이 지났을 때 대신 하는 행동 [제안] (기획서 5절 "넘기면 자동 굴림").
 * 차례 시작이면 첫 유닛을 굴리고, 전투 카드는 내지 않고, 공격 선택은 공격하지 않음.
 * 그런 행동이 없으면(강제 전투 등) 봇과 같게 고름. 갈림길은 도착에 가까운 쪽.
 */
export function timeoutAction(s: GameState): Action {
  const legal = legalActions(s);
  const pick =
    s.pending.kind === 'turn'
      ? legal.find((a) => a.type === 'roll')
      : s.pending.kind === 'battle-card'
        ? legal.find((a) => a.type === 'card' && a.item === null)
        : s.pending.kind === 'attack'
          ? legal.find((a) => a.type === 'attack' && a.target === null)
          : undefined;
  return pick ?? botAction(s);
}

/** 봇 실력 [제안: 원작 연습방 AI는 한 가지. 혼자 하는 사람을 위해 쉬움·어려움을 더함] */
export type BotLevel = 'easy' | 'normal' | 'habit' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['normal', 'habit', 'hard', 'easy'];
/** habit: 보통 봇이되 대표 체스맨마다 두는 버릇이 다름 (bot-habit.ts) */
export const BOT_LEVEL_NAMES: Record<BotLevel, string> = { easy: '쉬움', normal: '보통', habit: '저마다 다르게', hard: '어려움' };

/** 상태로 정해지는 0~1 값 (같은 상태면 늘 같음 → 같은 판은 같게 흘러감) */
function stateNoise(s: GameState): number {
  const key = `${s.turn.number}|${s.turn.index}|${s.pending.kind}|${s.units.map((u) => u.tile).join(',')}|${s.players.map((p) => p.hand.length).join('')}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return (h % 10007) / 10007;
}

/**
 * 쉬운 봇: 전투 카드는 내지 않고, 갈림길·공격 상대·차례 행동은 절반쯤 아무거나 고름 (지는 싸움도 걺).
 * 늘 legalActions() 안에서만 고름.
 */
export function easyBotAction(s: GameState): Action {
  const legal = legalActions(s);
  if (legal.length === 0) throw new Error('할 수 있는 행동이 없습니다');
  const p = s.pending;
  if (p.kind === 'battle-card') return legal.find((a) => a.type === 'card' && a.item === null) ?? legal[0];
  const r = stateNoise(s);
  if (r < 0.4) return botAction(s);
  if (p.kind === 'turn') {
    // 손패는 아끼고 이동만 대충 (아이템을 쓰지 않음)
    const plain = legal.filter((a) => a.type !== 'item');
    const pool = plain.length > 0 ? plain : legal;
    return pool[Math.floor(((r - 0.4) / 0.6) * pool.length) % pool.length];
  }
  return legal[Math.floor(((r - 0.4) / 0.6) * legal.length) % legal.length];
}
