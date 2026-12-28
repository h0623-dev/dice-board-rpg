import { FLASH_LEAP_RANGE, FIXED_TOTALS, GAUGE_FULL, chargeGauge, clampGauge, generalAbilityEffect, UNIQUE_ABILITIES } from '../ability';
import { ATTRIBUTE_NAMES, type ItemId, type Side, type Slot, type Stat } from '../types';
import {
  POST_CARDS,
  applyPostCard,
  combatantFromKeeper,
  firstToAct,
  judgeBattle,
  otherSide,
  rollBattle,
  type BattleOutcome,
  type BattleRoll,
  type PostCard,
  type SideRoll,
} from '../battle';
import { chessman } from '../data/chessmen';
import { MAX_HAND, drawItem, item, addToHand } from '../data/items';
import { keeper as keeperDef, summonPool } from '../data/keepers';
import { tile, type TileId } from '../map';
import { rollMovement } from '../movement';
import { MAX_TEAM_SIZE, manaTrialFaces, validateTeam } from '../team';
import { JAIL_TURNS, MANA_SPRING_GAUGE, TILE_NAMES, dashSteps, rollCrossroads, rollJailEscape, rollManaTrial, rollMystery, tileAttribute, type TileKind } from '../tiles';
import {
  allied,
  backSteps,
  currentPlayer,
  itemName,
  keeperAt,
  keeperLabel,
  kindAt,
  memberOf,
  placementTiles,
  playerDistance,
  tileLabel,
  tilePlace,
  unitById,
  unitLabel,
  unitsAt,
} from './query';
import type { Action, GameEvent, GameState, PlayerEffect, Target, Tick, UnitEffect, UnitState } from './state';
import { GameRng, combatantForUnit, effectiveTeam, hasPlayerEffect, hasUnitEffect, moveOptionsForUnit } from './stats';

export interface Ctx {
  s: GameState;
  rng: GameRng;
  events: GameEvent[];
}

export interface ActionResult {
  state: GameState;
  events: GameEvent[];
}

const STAT_NAMES: Record<Stat, string> = { move: '이동', attack: '공격', defense: '방어', intellect: '지력' };
const SLOT_NAMES: Record<Slot, string> = { attack: '공격', defense: '방어', intellect: '지원' };

/** 카드형 어빌리티의 지속 턴 [원작] 발키리 3, 오리발 2, 짝·홀수 저주 3, 체인지 2. 자폭은 1 [제안] */
export const CARD_ABILITY_TURNS: Partial<Record<ItemId, number>> = {
  'mirror-spear': 3,
  deny: 2,
  'odd-brand': 3,
  'even-brand': 3,
  swap: 2,
  'mutual-ruin': 1,
};

/** 아이템 지속 턴 [원작] */
/**
 * 판 길이 제한 [원작: 「시간 내 골인이 없으면 전원 몰수」, 제한 값은 자료가 없어 새로 정함 — 제안 2026-12-17].
 * 이 바퀴를 다 돌도록 아무도 도착하지 못하면 판이 끝나고 남은 거리로 순위만 매기며 등유는 모두 몰수.
 * 봇끼리 1,680판을 돌려 50바퀴를 넘긴 판은 0.3%
 */
export const ROUND_LIMIT = 50;
/** 남은 바퀴가 이만큼일 때 진행 기록에 알림 */
const ROUND_WARN = [10, 5, 1];

const GALE_BOOTS_TURNS = 3;
const TRUCE_TURNS = 5;
const COLLAPSE_TURNS = 2;
const COLLAPSE_USER_TURNS = 3;

export function emit(ctx: Ctx, e: GameEvent): void {
  ctx.events.push(e);
}

/**
 * 행동 하나를 적용한 새 상태를 돌려준다. 원래 상태는 바뀌지 않는다.
 * 규칙에 맞지 않는 행동이면 Error를 던진다 (상태는 그대로).
 */
export function applyAction(state: GameState, action: Action): ActionResult {
  const s = structuredClone(state);
  const ctx: Ctx = { s, rng: new GameRng(s.rng, s.rigged), events: [] };
  dispatch(ctx, action);
  s.rng = ctx.rng.state;
  return { state: s, events: ctx.events };
}

function dispatch(ctx: Ctx, a: Action): void {
  const p = ctx.s.pending;
  switch (p.kind) {
    case 'over':
      throw new Error('이미 끝난 게임입니다');
    case 'turn':
      if (a.type === 'ability') return useAbility(ctx, a);
      if (a.type === 'item') return useItem(ctx, a);
      if (a.type === 'roll') return rollMove(ctx, a.unit);
      if (a.type === 'merge') return mergeUnits(ctx, a);
      break;
    case 'branch':
      if (a.type === 'branch') return chooseBranch(ctx, a.tile);
      break;
    case 'attack':
      if (a.type === 'attack') return chooseAttack(ctx, a.target);
      break;
    case 'battle-card':
      if (a.type === 'card') return playBattleCard(ctx, a.item);
      break;
  }
  throw new Error(`지금(${p.kind})은 ${a.type} 행동을 할 수 없습니다`);
}

function ownUnit(ctx: Ctx, id: string | undefined): UnitState {
  if (!id) throw new Error('유닛을 골라야 합니다');
  const u = unitById(ctx.s, id);
  if (u.owner !== currentPlayer(ctx.s)) throw new Error('내 유닛이 아닙니다');
  return u;
}

function assertSteps(steps: number | undefined, min: number, max: number): number {
  if (steps === undefined || !Number.isInteger(steps) || steps < min || steps > max) {
    throw new Error(`칸 수는 ${min}~${max} 사이여야 합니다`);
  }
  return steps;
}

// ─── 턴 ───────────────────────────────────────────────

export function startTurn(ctx: Ctx): void {
  const s = ctx.s;
  s.turn.number += 1;
  s.turn.abilityUsed = false;
  s.turn.itemUsed = false;
  s.turn.rolled = false;
  const pid = currentPlayer(s);
  tickEffects(ctx, pid, 'start');
  s.turn.jailedAtStart = s.units.filter((u) => u.owner === pid && u.jail > 0).map((u) => u.id);
  s.pending = { kind: 'turn', player: pid };
  emit(ctx, { type: 'turn', player: pid, text: `── ${s.turn.number}턴 (${s.turn.round}바퀴) ${s.players[pid].name}의 차례 ──` });
}

function endTurn(ctx: Ctx): void {
  const s = ctx.s;
  const pid = currentPlayer(s);
  tickEffects(ctx, pid, 'end');
  for (const id of s.turn.jailedAtStart) {
    // 그림자 표식으로 풀려난 뒤 합류해 사라졌을 수 있음
    const u = s.units.find((x) => x.id === id);
    if (u && u.jail > 0) u.jail -= 1;
  }
  s.turn.index = (s.turn.index + 1) % s.order.length;
  if (s.turn.index === 0) {
    s.turn.round += 1;
    if (s.turn.round > ROUND_LIMIT) return timeUp(ctx);
    const left = ROUND_LIMIT - s.turn.round + 1;
    if (ROUND_WARN.includes(left)) emit(ctx, { type: 'setup', text: `⏳ ${left === 1 ? '마지막 바퀴입니다' : `${left}바퀴 남았습니다`} — ${ROUND_LIMIT}바퀴 안에 아무도 도착하지 못하면 등유를 모두 몰수합니다` });
  }
  startTurn(ctx);
}

/** 바퀴 제한 끝: 아무도 도착하지 못함 → 남은 거리로 순위, 등유 몰수 */
function timeUp(ctx: Ctx): void {
  const s = ctx.s;
  s.turn.round = ROUND_LIMIT;
  s.motion = null;
  s.battle = null;
  s.forfeit = true;
  s.ranking = s.players.map((p) => p.id).sort((a, b) => playerDistance(s, a) - playerDistance(s, b) || s.order.indexOf(a) - s.order.indexOf(b));
  s.pending = { kind: 'over' };
  emit(ctx, { type: 'setup', text: `⌛ ${ROUND_LIMIT}바퀴가 지나도록 아무도 첫 등불 탑에 닿지 못했습니다 — 등유 전원 몰수` });
}

/** 공격 계열은 내 턴 끝, 방어 계열은 다음 내 턴 시작에 1 감소 [원작] */
function tickEffects(ctx: Ctx, pid: number, when: Tick): void {
  const s = ctx.s;
  const dec = <T extends { turns: number; tick: Tick }>(list: T[]): T[] =>
    list.map((e) => (e.tick === when ? { ...e, turns: e.turns - 1 } : e)).filter((e) => e.turns > 0);
  for (const u of s.units) if (u.owner === pid) u.effects = dec(u.effects);
  s.players[pid].effects = dec(s.players[pid].effects);
}

/** 이동·전투가 다 끝난 뒤: 굴렸으면 턴 종료, 아니면 같은 턴 계속 */
function afterResolution(ctx: Ctx): void {
  const s = ctx.s;
  if (s.winner !== null) return;
  if (s.turn.rolled) endTurn(ctx);
  else s.pending = { kind: 'turn', player: currentPlayer(s) };
}

function win(ctx: Ctx, u: UnitState): void {
  const s = ctx.s;
  s.winner = u.owner;
  s.motion = null;
  s.battle = null;
  const others = s.players
    .map((p) => p.id)
    .filter((id) => id !== u.owner)
    .sort((a, b) => playerDistance(s, a) - playerDistance(s, b) || s.order.indexOf(a) - s.order.indexOf(b));
  s.ranking = [u.owner, ...others];
  s.pending = { kind: 'over' };
  emit(ctx, { type: 'over', player: u.owner, unit: u.id, tile: u.tile, text: `★ ${unitLabel(s, u)} 첫 등불 탑 도착! ${s.players[u.owner].name} 승리` });
}

// ─── 합류 ─────────────────────────────────────────────

/**
 * [제안] 같은 칸에 선 내 유닛끼리 합류 (최대 3명, 분리 불가). 굴리기 전에 몇 번이든 가능.
 * 감옥에 갇힌 유닛은 합류할 수 없다. 게이지·지속 효과는 그대로 가져간다.
 */
function mergeUnits(ctx: Ctx, a: Extract<Action, { type: 'merge' }>): void {
  const s = ctx.s;
  const from = ownUnit(ctx, a.unit);
  const into = ownUnit(ctx, a.into);
  if (from.id === into.id) throw new Error('같은 유닛입니다');
  if (from.tile !== into.tile) throw new Error('같은 칸에 있어야 합류할 수 있습니다');
  if (from.jail > 0 || into.jail > 0) throw new Error('감옥에 갇힌 유닛은 합류할 수 없습니다');
  const members = [...into.members, ...from.members];
  if (members.length > MAX_TEAM_SIZE) throw new Error(`팀은 최대 ${MAX_TEAM_SIZE}명입니다`);
  for (const m of members) {
    const slot = a.slots[m.chessman];
    if (!slot) throw new Error(`${chessman(m.chessman).name}의 자리를 정해야 합니다`);
    m.slot = slot;
  }
  const errors = validateTeam({ members: members.map((m) => ({ chessman: chessman(m.chessman), slot: m.slot })) });
  if (errors.length > 0) throw new Error(errors.join(', '));
  into.members = members;
  into.effects = [...into.effects, ...from.effects];
  s.units = s.units.filter((u) => u.id !== from.id);
  const roster = members.map((m) => `${chessman(m.chessman).name} ${SLOT_NAMES[m.slot]}`).join(', ');
  emit(ctx, { type: 'merge', player: into.owner, unit: into.id, tile: into.tile, text: `${s.players[into.owner].name}: 합류 → ${unitLabel(s, into)} (${roster})` });
}

// ─── 어빌리티 ─────────────────────────────────────────

function addUnitEffect(u: UnitState, e: UnitEffect): void {
  u.effects.push(e);
}

function addPlayerEffect(ctx: Ctx, pid: number, type: PlayerEffect['type'], turns: number, tick: Tick): void {
  const p = ctx.s.players[pid];
  const existing = p.effects.find((e) => e.type === type);
  // [제안] 같은 효과를 다시 쓰면 지속 시간만 갱신
  if (existing) existing.turns = Math.max(existing.turns, turns);
  else p.effects.push({ type, turns, tick });
}

function useAbility(ctx: Ctx, a: Extract<Action, { type: 'ability' }>): void {
  const s = ctx.s;
  if (s.turn.abilityUsed) throw new Error('어빌리티는 한 턴에 한 번만 쓸 수 있습니다');
  const u = ownUnit(ctx, a.unit);
  const m = memberOf(u, a.chessman);
  if (m.gauge < GAUGE_FULL) throw new Error('게이지가 다 차지 않았습니다');
  const def = chessman(m.chessman);
  const ab = def.ability;
  m.gauge = 0;
  s.turn.abilityUsed = true;
  const who = `${s.players[u.owner].name}의 ${def.name}`;

  if (ab.kind === 'general') {
    const g = generalAbilityEffect(ab.stat, ab.grade);
    addUnitEffect(u, { type: 'general', chessman: def.id, stat: ab.stat, grade: ab.grade, turns: g.turns, tick: ab.stat === 'defense' ? 'start' : 'end' });
    const what = g.extraDice ? `주사위 +${g.extraDice}` : g.flat ? `최종값 +${g.flat}` : `+${g.intellect}`;
    emit(ctx, { type: 'ability', player: u.owner, unit: u.id, text: `${who}: ${STAT_NAMES[ab.stat]} ${ab.grade} 어빌리티 (${STAT_NAMES[ab.stat]} ${what}, ${g.turns}턴)` });
    return afterResolution(ctx);
  }

  if (ab.kind === 'card') {
    const def2 = item(ab.item);
    emit(ctx, { type: 'ability', player: u.owner, unit: u.id, text: `${who}: 카드형 어빌리티 「${def2.name}」` });
    if (def2.timing === 'turn') {
      if (!applyTurnItem(ctx, u.owner, ab.item, a)) afterResolution(ctx);
      return;
    }
    const turns = CARD_ABILITY_TURNS[ab.item] ?? 1;
    addUnitEffect(u, { type: 'battle-card', item: ab.item, turns, tick: 'start' });
    return afterResolution(ctx);
  }

  const name = UNIQUE_ABILITIES[ab.id].name;
  const say = (detail: string) => emit(ctx, { type: 'ability', player: u.owner, unit: u.id, text: `${who}: 「${name}」 ${detail}` });
  switch (ab.id) {
    case 'flash-leap': {
      const steps = ctx.rng.int(FLASH_LEAP_RANGE.min, FLASH_LEAP_RANGE.max);
      m.leapPenalty += 1;
      say(`${steps}칸 도약 (이 체스맨은 공·방 주사위 −${m.leapPenalty})`);
      return startMotion(ctx, u, steps, false);
    }
    case 'dimension-walk':
    case 'shortcut': {
      const steps = assertSteps(a.steps, 1, ab.id === 'shortcut' ? 4 : 6);
      say(`${steps}칸 이동`);
      return startMotion(ctx, u, steps, false);
    }
    case 'star-wisdom':
      addUnitEffect(u, { type: 'star-wisdom', turns: 2, tick: 'end' });
      say('팀 지력 +3 (2턴)');
      break;
    case 'unbreakable-wall':
      addUnitEffect(u, { type: 'fixed', chessman: def.id, role: 'defense', value: FIXED_TOTALS.unbreakableWall, turns: 2, tick: 'start' });
      say(`방어 최종값 ${FIXED_TOTALS.unbreakableWall} 고정 (2턴)`);
      break;
    case 'shatter-strike':
      addUnitEffect(u, { type: 'fixed', chessman: def.id, role: 'attack', value: FIXED_TOTALS.shatterStrike, turns: 2, tick: 'end' });
      say(`공격 최종값 ${FIXED_TOTALS.shatterStrike} 고정 (2턴)`);
      break;
    case 'black-iron':
      addUnitEffect(u, { type: 'fixed', chessman: def.id, role: 'attack', value: FIXED_TOTALS.blackIronAttack, turns: 2, tick: 'end' });
      addUnitEffect(u, { type: 'fixed', chessman: def.id, role: 'defense', value: FIXED_TOTALS.blackIronDefense, turns: 1, tick: 'start' });
      say(`공격 ${FIXED_TOTALS.blackIronAttack} 고정 (2턴), 방어 ${FIXED_TOTALS.blackIronDefense} 고정 (1턴)`);
      break;
    case 'gatekeeper':
      addUnitEffect(u, { type: 'gatekeeper', turns: 3, tick: 'start' });
      say('3턴 동안 이 칸에 멈춘 팀과 무조건 전투');
      break;
    case 'raider':
      addUnitEffect(u, { type: 'raider', turns: 3, tick: 'end' });
      say('3턴 동안 이동 중 처음 만난 팀과 무조건 전투');
      break;
  }
  afterResolution(ctx);
}

// ─── 아이템 (자기 턴) ─────────────────────────────────

function useItem(ctx: Ctx, a: Extract<Action, { type: 'item' }>): void {
  const s = ctx.s;
  const pid = currentPlayer(s);
  if (s.turn.itemUsed) throw new Error('아이템은 한 턴에 한 장만 쓸 수 있습니다');
  const hand = s.players[pid].hand;
  const at = hand.indexOf(a.item);
  if (at < 0) throw new Error('손에 없는 카드입니다');
  if (item(a.item).timing !== 'turn') throw new Error('전투 중에 쓰는 카드입니다');
  hand.splice(at, 1);
  s.turn.itemUsed = true;
  if (!applyTurnItem(ctx, pid, a.item, a)) afterResolution(ctx);
}

interface ItemParams {
  unit?: string;
  steps?: number;
  tile?: TileId;
}

/** 자기 턴 아이템 효과. 이동을 시작해 흐름을 넘겼으면 true */
function applyTurnItem(ctx: Ctx, pid: number, id: ItemId, params: ItemParams): boolean {
  const s = ctx.s;
  const me = s.players[pid].name;
  const say = (text: string, unit?: string) => emit(ctx, { type: 'item', player: pid, unit, text: `${me}: 「${itemName(id)}」 ${text}` });
  switch (id) {
    case 'feather-leap': {
      const u = ownUnit(ctx, params.unit);
      const steps = assertSteps(params.steps, 1, 12);
      say(`${unitLabel(s, u)} ${steps}칸 전진`, u.id);
      startMotion(ctx, u, steps, false);
      return true;
    }
    case 'step-tune': {
      const u = ownUnit(ctx, params.unit);
      const steps = params.steps ?? 0;
      if (!Number.isInteger(steps) || steps === 0 || Math.abs(steps) > 4) throw new Error('칸 수는 −4~−1 또는 1~4여야 합니다');
      if (steps > 0) {
        say(`${unitLabel(s, u)} ${steps}칸 전진`, u.id);
        startMotion(ctx, u, steps, false);
        return true;
      }
      if (-steps > backSteps(u)) throw new Error('그만큼 뒤로 갈 수 없습니다');
      moveBack(u, -steps);
      say(`${unitLabel(s, u)} ${-steps}칸 후진 → ${tileLabel(s, u.tile)}`, u.id);
      // [제안] 아이템으로 뒤로 간 칸은 효과가 발동함 (후퇴와 다름)
      settle(ctx, u, true);
      return true;
    }
    case 'gale-boots':
      addPlayerEffect(ctx, pid, 'gale-boots', GALE_BOOTS_TURNS, 'end');
      say(`${GALE_BOOTS_TURNS}턴 동안 이동 주사위 +1`);
      return false;
    case 'charge-25':
    case 'charge-50': {
      const amount = id === 'charge-25' ? 25 : 50;
      for (const u of s.units) {
        if (!allied(s, u.owner, pid)) continue;
        for (const m of u.members) m.gauge = clampGauge(m.gauge + amount);
      }
      say(`아군 게이지 +${amount}%`);
      return false;
    }
    case 'disrupt-25':
    case 'disrupt-50': {
      const amount = id === 'disrupt-25' ? 25 : 50;
      for (const u of s.units) {
        if (u.owner === pid) continue;
        for (const m of u.members) m.gauge = clampGauge(m.gauge - amount);
      }
      say(`다른 플레이어 게이지 −${amount}%`);
      return false;
    }
    case 'sage-ring':
      s.players[pid].sageRings += 1;
      say('게임 끝까지 솔로 공격·2인 방어·3인 지력 +1');
      return false;
    case 'collapse':
      for (const p of s.players) addPlayerEffect(ctx, p.id, 'collapse', p.id === pid ? COLLAPSE_USER_TURNS : COLLAPSE_TURNS, 'end');
      say(`모든 체스맨 지력 외 스탯 반감 (${COLLAPSE_TURNS}턴, 사용자 ${COLLAPSE_USER_TURNS}턴)`);
      return false;
    case 'truce-flag':
      addPlayerEffect(ctx, pid, 'truce', TRUCE_TURNS, 'start');
      say(`${TRUCE_TURNS}턴 동안 플레이어 팀과 전투하지 않음`);
      return false;
    case 'curse-seal': {
      const u = ownUnit(ctx, params.unit);
      const k = kindAt(s, u.tile);
      if (k === 'start' || k === 'goal') throw new Error('출발·도착 칸에는 쓸 수 없습니다');
      s.overrides[u.tile] = 'curse';
      // [원작] 감옥·행운·불운 무효화에도 쓰임 → 그 칸에 있던 유닛의 감옥·행운·불운 상태 해제 [제안]
      for (const o of unitsAt(s, u.tile)) {
        o.jail = 0;
        o.luck = null;
      }
      say(`${tilePlace(s, u.tile)} 자리 칸을 저주의 칸으로 바꿈`, u.id);
      return false;
    }
    case 'trap-bomb':
    case 'summon-a':
    case 'summon-b':
    case 'summon-c': {
      const u = ownUnit(ctx, params.unit);
      if (!params.tile || !placementTiles(s, u).includes(params.tile)) throw new Error('앞 1~6칸 중 빈 칸을 골라야 합니다');
      if (id === 'trap-bomb') {
        s.bombs.push(params.tile);
        say(`${tileLabel(s, params.tile)} 칸에 폭탄 설치`, u.id);
      } else {
        const grade = id === 'summon-a' ? 'A' : id === 'summon-b' ? 'B' : 'C';
        const kd = ctx.rng.pick(summonPool(grade));
        const k = { id: `k${s.nextId++}`, keeper: kd.id, tile: params.tile };
        s.keepers.push(k);
        say(`${tileLabel(s, params.tile)} 칸에 ${keeperLabel(k)} 소환`, u.id);
      }
      return false;
    }
    default:
      throw new Error(`자기 턴에 쓰는 카드가 아닙니다: ${id}`);
  }
}

// ─── 이동 ─────────────────────────────────────────────

function rollMove(ctx: Ctx, unitId: string): void {
  const s = ctx.s;
  const u = ownUnit(ctx, unitId);
  s.turn.rolled = true;
  if (u.jail > 0) {
    const r = rollJailEscape(ctx.rng);
    if (!r.escaped) {
      emit(ctx, { type: 'jail', unit: u.id, dice: r.dice, text: `${unitLabel(s, u)} 감옥 탈출 실패 [${r.dice.join(', ')}] (남은 ${u.jail}턴)` });
      return afterResolution(ctx);
    }
    u.jail = 0;
    emit(ctx, { type: 'jail', unit: u.id, dice: r.dice, text: `${unitLabel(s, u)} 감옥 탈출! [${r.dice.join(', ')}]` });
  }
  const roll = rollMovement(ctx.rng, effectiveTeam(s, u), moveOptionsForUnit(s, u));
  const luck = u.luck ? (u.luck === 'high' ? ' 행운' : ' 불운') : '';
  u.luck = null;
  const extra = [roll.attributeBonus ? `속성 ${roll.attributeBonus > 0 ? '+' : ''}${roll.attributeBonus}` : '', roll.flatBonus ? `+${roll.flatBonus}` : '']
    .filter(Boolean)
    .join(' ');
  emit(ctx, {
    type: 'move-roll',
    unit: u.id,
    dice: roll.dice,
    sides: roll.sides,
    steps: roll.total,
    text: `${unitLabel(s, u)} 이동 주사위 ${roll.sides}면 [${roll.dice.join(', ')}]${luck}${extra ? ' ' + extra : ''} → ${roll.total}칸`,
  });
  startMotion(ctx, u, roll.total, true);
}

function startMotion(ctx: Ctx, u: UnitState, steps: number, charge: boolean): void {
  ctx.s.motion = { unit: u.id, remaining: steps, path: [], charge };
  advance(ctx);
}

function chooseBranch(ctx: Ctx, tileId: TileId): void {
  const s = ctx.s;
  const p = s.pending;
  if (p.kind !== 'branch' || !s.motion) throw new Error('갈림길이 아닙니다');
  if (!p.options.includes(tileId)) throw new Error('갈 수 없는 칸입니다');
  s.motion.choice = tileId;
  advance(ctx);
}

/** 약탈자: 이동 중 처음 만난 팀 (정전 나팔 무시) [원작] */
function raidTargets(s: GameState, u: UnitState): UnitState[] {
  if (u.tile === s.map.start) return [];
  return unitsAt(s, u.tile).filter((o) => o.id !== u.id && !allied(s, o.owner, u.owner));
}

function advance(ctx: Ctx): void {
  const s = ctx.s;
  const m = s.motion!;
  const u = unitById(s, m.unit);
  while (m.remaining > 0) {
    const t = tile(s.map, u.tile);
    if (t.next.length === 0) break;
    let next: TileId;
    if (t.next.length > 1) {
      if (m.choice && t.next.includes(m.choice)) {
        next = m.choice;
        m.choice = undefined;
      } else {
        s.pending = { kind: 'branch', player: u.owner, unit: u.id, options: [...t.next] };
        return;
      }
    } else {
      next = t.next[0];
    }
    u.tile = next;
    u.trail.push(next);
    m.path.push(next);
    m.remaining -= 1;
    // [제안] 수문장 칸은 지나갈 수 없고 멈춤. 도착 칸에 닿으면 멈춤
    if (keeperAt(s, next) || kindAt(s, next) === 'goal') break;
    if (hasUnitEffect(u, 'raider') && raidTargets(s, u).length > 0) break;
  }
  s.motion = null;
  if (m.path.length > 0) {
    emit(ctx, { type: 'move', unit: u.id, tile: u.tile, text: `${unitLabel(s, u)} ${m.path.length}칸 이동 → ${tileLabel(s, u.tile)}` });
    if (m.charge) chargeUnit(ctx, u, m.path.length);
  }
  settle(ctx, u, true);
}

/** 앞으로 간 칸 수만큼 게이지 충전 [원작] */
function chargeUnit(ctx: Ctx, u: UnitState, tiles: number): void {
  for (const m of u.members) {
    const before = m.gauge;
    m.gauge = chargeGauge(before, chessman(m.chessman), tiles);
    if (before < GAUGE_FULL && m.gauge >= GAUGE_FULL) {
      emit(ctx, { type: 'gauge', unit: u.id, text: `${chessman(m.chessman).name} 게이지 100%` });
    }
  }
}

/** 지나온 길을 되짚어 뒤로 [제안] */
function moveBack(u: UnitState, steps: number): number {
  let moved = 0;
  while (moved < steps && u.trail.length > 1) {
    u.trail.pop();
    moved += 1;
  }
  u.tile = u.trail[u.trail.length - 1];
  return moved;
}

function sendToStart(ctx: Ctx, u: UnitState): void {
  u.tile = ctx.s.map.start;
  u.trail = [ctx.s.map.start];
  u.jail = 0;
}

/**
 * 칸에 멈춘 뒤 처리: 도착 → 수문장 → 폭탄 → 칸 효과 → 전투 확인
 * withTileEffect=false: 관문으로 도착한 칸 (효과 없음)
 */
function settle(ctx: Ctx, u: UnitState, withTileEffect: boolean): void {
  const s = ctx.s;
  if (kindAt(s, u.tile) === 'goal') return win(ctx, u);
  const k = keeperAt(s, u.tile);
  if (k) return startBattle(ctx, u, { kind: 'keeper', id: k.id }, true);
  const bomb = s.bombs.indexOf(u.tile);
  if (bomb >= 0) {
    s.bombs.splice(bomb, 1);
    sendToStart(ctx, u);
    emit(ctx, { type: 'tile', unit: u.id, tile: u.tile, text: `💥 매설 화약! ${unitLabel(s, u)} 출발점으로` });
    return afterResolution(ctx);
  }
  if (withTileEffect && applyTileEffect(ctx, u, kindAt(s, u.tile))) return;
  encounter(ctx, u);
}

/** 칸 효과. 흐름을 넘겼으면(질주·관문·후진) true */
function applyTileEffect(ctx: Ctx, u: UnitState, kind: TileKind): boolean {
  const s = ctx.s;
  const say = (text: string) => emit(ctx, { type: 'tile', unit: u.id, tile: u.tile, text });
  const who = unitLabel(s, u);
  switch (kind) {
    case 'dash3':
    case 'dash4': {
      const steps = dashSteps(kind);
      say(`${TILE_NAMES[kind]}: ${steps}칸 더 전진`);
      startMotion(ctx, u, steps, true);
      return true;
    }
    case 'jail':
      u.jail = JAIL_TURNS;
      say(`감옥: ${who} ${JAIL_TURNS}턴 동안 갇힘`);
      return false;
    case 'mystery': {
      let fixed = s.mysteries[u.tile];
      if (!fixed) {
        fixed = rollMystery(ctx.rng);
        s.mysteries[u.tile] = fixed;
        say(`수수께끼: 이 칸은 이제 「${TILE_NAMES[fixed]}」`);
      } else {
        say(`수수께끼: 「${TILE_NAMES[fixed]}」`);
      }
      return applyTileEffect(ctx, u, fixed);
    }
    case 'whim': {
      const k = rollMystery(ctx.rng);
      say(`변덕: 이번에는 「${TILE_NAMES[k]}」`);
      return applyTileEffect(ctx, u, k);
    }
    case 'chest': {
      const hand = s.players[u.owner].hand;
      if (hand.length >= MAX_HAND) {
        say('보물상자: 손패가 가득 차 받지 못함');
      } else {
        const got = drawItem(ctx.rng, s.itemPool);
        s.players[u.owner].hand = addToHand(hand, got).hand;
        say(`보물상자: 「${itemName(got)}」 획득`);
      }
      return false;
    }
    case 'attr-sword':
    case 'attr-cup':
    case 'attr-wand':
    case 'attr-disk': {
      const attr = tileAttribute(kind)!;
      s.attribute = attr;
      say(`맵 속성이 ${ATTRIBUTE_NAMES[attr]}(으)로 바뀜`);
      return false;
    }
    case 'mana-spring':
      for (const m of u.members) m.gauge = clampGauge(m.gauge + MANA_SPRING_GAUGE);
      say(`마력샘: 게이지 +${MANA_SPRING_GAUGE}%`);
      return false;
    case 'mana-trial': {
      const faces = manaTrialFaces(effectiveTeam(s, u));
      const r = rollManaTrial(ctx.rng, faces);
      // [제안] 성공하면 팀원 전원 게이지 100%
      if (r.success) for (const m of u.members) m.gauge = GAUGE_FULL;
      emit(ctx, {
        type: 'tile',
        unit: u.id,
        tile: u.tile,
        dice: [r.roll],
        text: `마력 시험: 1~${faces} 중 하나면 성공, 굴림 ${r.roll} → ${r.success ? '게이지 100%!' : '실패'}`,
      });
      return false;
    }
    case 'gate-green':
    case 'gate-yellow':
    case 'gate-blue': {
      const dest = tile(s.map, u.tile).warpTo!;
      const from = u.tile;
      u.tile = dest;
      u.trail.push(dest);
      emit(ctx, { type: 'warp', unit: u.id, tile: dest, text: `${TILE_NAMES[kind]}: ${tilePlace(s, from)} → ${tileLabel(s, dest)}` });
      // [제안] 관문으로 도착한 칸의 효과는 발동하지 않음
      settle(ctx, u, false);
      return true;
    }
    case 'curse':
      s.players[u.owner].hand = [];
      say('저주의 칸: 가진 아이템을 모두 잃음');
      return false;
    case 'blessing': {
      const p = s.players[u.owner];
      const got: ItemId[] = [];
      while (p.hand.length < MAX_HAND) {
        const id = drawItem(ctx.rng, s.itemPool);
        p.hand.push(id);
        got.push(id);
      }
      say(got.length ? `축복의 칸: ${got.map(itemName).join(', ')} 획득` : '축복의 칸: 손패가 이미 가득 참');
      return false;
    }
    case 'luck':
    case 'misfortune':
      u.luck = kind === 'luck' ? 'high' : 'low';
      say(kind === 'luck' ? '행운: 다음 이동 주사위는 높은 눈' : '불운: 다음 이동 주사위는 낮은 눈');
      return false;
    case 'crossroads': {
      const r = rollCrossroads(ctx.rng);
      const e = r.effect;
      let result = '무사 통과';
      if (e.kind === 'back') {
        moveBack(u, e.steps);
        result = `${e.steps}칸 후진 → ${tileLabel(s, u.tile)}`;
      } else if (e.kind === 'start') {
        sendToStart(ctx, u);
        result = '출발점으로';
      }
      emit(ctx, { type: 'tile', unit: u.id, tile: u.tile, dice: [...r.dice], text: `생사의 갈림길: [${r.dice.join(', ')}] 차이 ${r.diff} → ${result}` });
      if (e.kind === 'none') return false;
      // [제안] 갈림길로 물러난 칸은 효과·전투 없음 (후퇴와 같음)
      afterResolution(ctx);
      return true;
    }
    case 'start':
    case 'goal':
    case 'empty':
    case 'deco':
    case 'arena':
      return false;
  }
}

// ─── 전투 ─────────────────────────────────────────────

function encounter(ctx: Ctx, u: UnitState): void {
  const s = ctx.s;
  // [제안] 출발 칸에서는 전투 없음
  if (u.tile === s.map.start) return afterResolution(ctx);
  // 전투 없음 방: 상대 유닛과는 결투장·약탈자라도 싸우지 않음
  if (s.noBattle) return afterResolution(ctx);
  const others = unitsAt(s, u.tile).filter((o) => o.id !== u.id && !allied(s, o.owner, u.owner));
  if (others.length === 0) return afterResolution(ctx);
  const truce = (pid: number) => hasPlayerEffect(s.players[pid], 'truce');
  const myTruce = truce(u.owner);
  const raider = hasUnitEffect(u, 'raider');
  const arena = kindAt(s, u.tile) === 'arena';
  // 무조건 전투: 약탈자·문지기(휴전 무시) / 결투장(휴전이면 무시) [원작]
  const forced = others.filter((o) => raider || hasUnitEffect(o, 'gatekeeper') || (arena && !myTruce && !truce(o.owner)));
  if (forced.length > 0) return startBattle(ctx, u, { kind: 'unit', id: forced[0].id }, true);
  const optional = others.filter((o) => !myTruce && !truce(o.owner));
  if (optional.length === 0) return afterResolution(ctx);
  s.pending = { kind: 'attack', player: u.owner, unit: u.id, targets: optional.map((o) => ({ kind: 'unit', id: o.id })) };
}

function chooseAttack(ctx: Ctx, target: Target | null): void {
  const s = ctx.s;
  const p = s.pending;
  if (p.kind !== 'attack') throw new Error('공격을 고를 때가 아닙니다');
  const u = unitById(s, p.unit);
  if (target === null) {
    emit(ctx, { type: 'battle-start', unit: u.id, text: `${unitLabel(s, u)} 전투하지 않음` });
    return afterResolution(ctx);
  }
  if (!p.targets.some((t) => t.kind === target.kind && t.id === target.id)) throw new Error('공격할 수 없는 상대입니다');
  startBattle(ctx, u, target, false);
}

function targetUnit(ctx: Ctx, t: Target): UnitState | null {
  return t.kind === 'unit' ? unitById(ctx.s, t.id) : null;
}

function targetKeeper(ctx: Ctx, t: Target) {
  if (t.kind !== 'keeper') return null;
  const k = ctx.s.keepers.find((x) => x.id === t.id);
  if (!k) throw new Error(`없는 수문장: ${t.id}`);
  return k;
}

function targetLabel(ctx: Ctx, t: Target): string {
  const u = targetUnit(ctx, t);
  return u ? unitLabel(ctx.s, u) : keeperLabel(targetKeeper(ctx, t)!);
}

function sidePlayer(ctx: Ctx, side: Side): number | null {
  const b = ctx.s.battle!;
  if (side === 'attacker') return unitById(ctx.s, b.attacker).owner;
  return targetUnit(ctx, b.target)?.owner ?? null;
}

function sideUnit(ctx: Ctx, side: Side): UnitState | null {
  const b = ctx.s.battle!;
  return side === 'attacker' ? unitById(ctx.s, b.attacker) : targetUnit(ctx, b.target);
}

function startBattle(ctx: Ctx, u: UnitState, target: Target, forced: boolean): void {
  const s = ctx.s;
  s.battle = {
    attacker: u.id,
    target,
    forced,
    stage: 'pre-attacker',
    used: { attacker: false, defender: false },
    mirror: { attacker: false, defender: false },
    roll: null,
    first: null,
  };
  emit(ctx, { type: 'battle-start', unit: u.id, tile: u.tile, target, text: `⚔ ${forced ? '무조건 전투' : '전투'}: ${unitLabel(s, u)} → ${targetLabel(ctx, target)}` });
  continueBattle(ctx);
}

/** 이번 전투에 쓸 수 있는 카드 (손패 + 카드형 어빌리티 효과) */
export function battleCardOptions(ctx: Ctx, side: Side, phase: 'pre' | 'post'): ItemId[] {
  const b = ctx.s.battle!;
  if (b.used[side]) return [];
  const pid = sidePlayer(ctx, side);
  if (pid === null) return [];
  const timing = phase === 'pre' ? 'pre-battle' : 'post-battle';
  const fromEffects = (sideUnit(ctx, side)?.effects ?? []).flatMap((e) => (e.type === 'battle-card' && item(e.item).timing === timing ? [e.item] : []));
  const fromHand = ctx.s.players[pid].hand.filter((i) => item(i).timing === timing);
  return [...new Set([...fromEffects, ...fromHand])];
}

function continueBattle(ctx: Ctx): void {
  const s = ctx.s;
  const b = s.battle!;
  for (let guard = 0; guard < 500; guard++) {
    switch (b.stage) {
      case 'pre-attacker':
      case 'pre-defender': {
        const side: Side = b.stage === 'pre-attacker' ? 'attacker' : 'defender';
        const options = battleCardOptions(ctx, side, 'pre');
        if (options.length > 0) {
          s.pending = { kind: 'battle-card', player: sidePlayer(ctx, side)!, side, phase: 'pre', options };
          return;
        }
        b.stage = side === 'attacker' ? 'pre-defender' : 'roll';
        break;
      }
      case 'roll':
        rollBattleNow(ctx);
        b.stage = 'post-first';
        break;
      case 'post-first':
      case 'post-second': {
        const side: Side = b.stage === 'post-first' ? b.first! : otherSide(b.first!);
        const options = battleCardOptions(ctx, side, 'post');
        if (options.length > 0) {
          s.pending = { kind: 'battle-card', player: sidePlayer(ctx, side)!, side, phase: 'post', options };
          return;
        }
        b.stage = b.stage === 'post-first' ? 'post-second' : 'judge';
        break;
      }
      case 'judge': {
        const out = judgeBattle(b.roll!);
        if (out.kind === 'tie') {
          // 동점이면 다시 굴림, 노획한 창 효과는 사라짐 [원작 + 제안]
          emit(ctx, { type: 'battle-roll', text: `동점 ${b.roll!.attacker.total} : ${b.roll!.defender.total} → 다시 굴림` });
          b.mirror = { attacker: false, defender: false };
          b.stage = 'roll';
          break;
        }
        return resolveBattle(ctx, out);
      }
    }
  }
  throw new Error('전투가 끝나지 않습니다');
}

function sideText(name: string, r: SideRoll): string {
  if (r.fixed !== null) return `${name} 고정 ${r.total}`;
  const dice = r.dice.map((d, i) => (r.removed.includes(i) ? `(${d})` : String(d))).join('+');
  const parts = [`[${dice}]`];
  if (r.intellect) parts.push(`지력+${r.intellect}`);
  if (r.attribute) parts.push(`속성${r.attribute > 0 ? '+' : ''}${r.attribute}`);
  if (r.flat) parts.push(`+${r.flat}`);
  return `${name} ${parts.join(' ')} = ${r.total}`;
}

export function battleRollText(r: BattleRoll, attackerName: string, defenderName: string): string {
  return `${sideText(attackerName, r.attacker)} : ${sideText(defenderName, r.defender)}`;
}

function rollBattleNow(ctx: Ctx): void {
  const s = ctx.s;
  const b = s.battle!;
  const att = unitById(s, b.attacker);
  const defU = targetUnit(ctx, b.target);
  const defK = targetKeeper(ctx, b.target);
  const aName = unitLabel(s, att);
  const dName = defU ? unitLabel(s, defU) : keeperLabel(defK!);
  // 고정값끼리 같으면(파쇄 일격 24 : 불괴의 성벽 24) 몇 번을 굴려도 동점이라, 다음 굴림부터는 고정 없이 주사위로 겨룸 [제안 2026-12-28]
  let plain = false;
  for (let guard = 0; guard < 100; guard++) {
    const a = combatantForUnit(s, att, 'attacker', b.mirror.attacker, aName);
    const d = defU ? combatantForUnit(s, defU, 'defender', b.mirror.defender, dName) : combatantFromKeeper(keeperDef(defK!.keeper));
    if (plain) a.fixedTotal = d.fixedTotal = null;
    const roll = rollBattle(ctx.rng, a, d, s.attribute);
    emit(ctx, { type: 'battle-roll', roll, text: battleRollText(roll, aName, dName) });
    if (roll.attacker.total !== roll.defender.total) {
      b.roll = roll;
      b.first = firstToAct(roll);
      return;
    }
    plain = plain || (a.fixedTotal !== null && d.fixedTotal !== null);
    emit(ctx, { type: 'battle-roll', text: plain ? '동점 → 고정값 없이 주사위로 다시 굴림' : '동점 → 다시 굴림' });
    b.mirror = { attacker: false, defender: false };
  }
  throw new Error('동점이 계속됩니다');
}

function playBattleCard(ctx: Ctx, id: ItemId | null): void {
  const s = ctx.s;
  const p = s.pending;
  const b = s.battle;
  if (p.kind !== 'battle-card' || !b) throw new Error('카드를 낼 때가 아닙니다');
  const next = (): void => {
    if (b.stage === 'pre-attacker') b.stage = 'pre-defender';
    else if (b.stage === 'pre-defender') b.stage = 'roll';
    else if (b.stage === 'post-first') b.stage = 'post-second';
    else b.stage = 'judge';
  };
  const who = s.players[p.player].name;
  if (id === null) {
    next();
    return continueBattle(ctx);
  }
  if (!p.options.includes(id)) throw new Error('낼 수 없는 카드입니다');
  const unit = sideUnit(ctx, p.side)!;
  // 카드형 어빌리티 효과로 쓸 수 있으면 손패를 아끼고, 아니면 손패에서 1장 소모
  if (!unit.effects.some((e) => e.type === 'battle-card' && e.item === id)) {
    const hand = s.players[p.player].hand;
    hand.splice(hand.indexOf(id), 1);
  }
  b.used[p.side] = true;
  if (p.phase === 'pre') {
    if (id !== 'mirror-spear') throw new Error('굴림 전에 쓰는 카드가 아닙니다');
    b.mirror[p.side] = true;
    emit(ctx, { type: 'card', player: p.player, text: `${who}: 「${itemName(id)}」 사용` });
    next();
    return continueBattle(ctx);
  }
  if (!(POST_CARDS as readonly ItemId[]).includes(id)) throw new Error('결과 후에 쓰는 카드가 아닙니다');
  const r = applyPostCard(b.roll!, p.side, id as PostCard);
  b.roll = r.roll;
  emit(ctx, { type: 'card', player: p.player, roll: r.roll, text: `${who}: 「${itemName(id)}」 → ${r.note}` });
  if (r.roll.voided || r.roll.mutualRuin) b.stage = 'judge';
  else next();
  continueBattle(ctx);
}

function retreat(ctx: Ctx, u: UnitState, diff: number, toStart: boolean): void {
  const s = ctx.s;
  if (toStart) {
    sendToStart(ctx, u);
    emit(ctx, { type: 'retreat', unit: u.id, tile: u.tile, text: `${unitLabel(s, u)} 차이 ${diff} → 출발점으로` });
    return;
  }
  const moved = moveBack(u, diff);
  // [제안] 감옥에서 밀려나면 풀려남. 후퇴로 도착한 칸의 효과는 없음
  if (moved > 0) u.jail = 0;
  emit(ctx, { type: 'retreat', unit: u.id, tile: u.tile, text: `${unitLabel(s, u)} ${moved}칸 후퇴 → ${tileLabel(s, u.tile)}` });
}

function removeKeeper(ctx: Ctx, id: string): void {
  ctx.s.keepers = ctx.s.keepers.filter((k) => k.id !== id);
}

function resolveBattle(ctx: Ctx, out: BattleOutcome): void {
  const s = ctx.s;
  const b = s.battle!;
  const att = unitById(s, b.attacker);
  const defU = targetUnit(ctx, b.target);
  const defK = targetKeeper(ctx, b.target);
  const dName = targetLabel(ctx, b.target);
  switch (out.kind) {
    case 'void':
      emit(ctx, { type: 'battle-result', text: '전투 무효' });
      break;
    case 'mutual-ruin':
      sendToStart(ctx, att);
      if (defU) sendToStart(ctx, defU);
      else removeKeeper(ctx, defK!.id);
      emit(ctx, { type: 'battle-result', text: `결사 돌격: ${unitLabel(s, att)}${defU ? `, ${dName}` : ''} 출발점으로${defK ? ` (${dName} 사라짐)` : ''}` });
      break;
    case 'tie':
      throw new Error('동점은 판정 전에 처리됩니다');
    case 'win': {
      const r = b.roll!;
      const score = `${r.attacker.total} : ${r.defender.total}`;
      if (out.winner === 'attacker') {
        s.players[att.owner].battleWins += 1;
        emit(ctx, { type: 'battle-result', unit: att.id, text: `${unitLabel(s, att)} 승리 (${score})` });
        if (defU) retreat(ctx, defU, out.diff, out.loserToStart);
        else {
          removeKeeper(ctx, defK!.id);
          emit(ctx, { type: 'battle-result', text: `${dName} 쓰러짐` });
        }
      } else {
        if (defU) s.players[defU.owner].battleWins += 1;
        emit(ctx, { type: 'battle-result', ...(defU ? { unit: defU.id } : {}), text: `${dName} 승리 (${score})` });
        retreat(ctx, att, out.diff, out.loserToStart);
      }
      break;
    }
  }
  s.battle = null;
  afterResolution(ctx);
}
