import { generalAbilityEffect } from '../ability';
import { combatantFromTeam, type Combatant } from '../battle';
import { chessman } from '../data/chessmen';
import type { MoveOptions } from '../movement';
import { Rng } from '../rng';
import type { ChessmanDef, Side, Team } from '../types';
import type { GameState, MemberState, PlayerState, UnitState } from './state';

/** 테스트·리플레이용: 정해 둔 값을 먼저 내놓는 난수 */
export class GameRng extends Rng {
  private readonly queue: number[];

  constructor(state: number, queue: number[]) {
    super(state);
    this.queue = queue;
  }

  override int(min: number, max: number): number {
    if (this.queue.length > 0) {
      const v = this.queue.shift()!;
      if (v < min || v > max) throw new Error(`정해 둔 값 ${v}이 범위 ${min}..${max} 밖입니다`);
      return v;
    }
    return super.int(min, max);
  }
}

/** 보급로 차단 [원작] 지력 외 스탯 반감(내림). 0이 되면 1 [제안] */
const half = (x: number): number => Math.max(1, Math.floor(x / 2));

export function hasPlayerEffect(p: PlayerState, type: PlayerState['effects'][number]['type']): boolean {
  return p.effects.some((e) => e.type === type);
}

export function hasUnitEffect(u: UnitState, type: UnitState['effects'][number]['type']): boolean {
  return u.effects.some((e) => e.type === type);
}

/** 지속 효과를 반영한 체스맨 능력치 */
export function effectiveChessman(state: GameState, unit: UnitState, member: MemberState): ChessmanDef {
  const base = chessman(member.chessman);
  const owner = state.players[unit.owner];
  let { move, attack, defense, intellect } = base;
  if (hasPlayerEffect(owner, 'collapse')) {
    move = half(move) as 1 | 2;
    attack = half(attack);
    defense = half(defense);
  }
  attack = Math.max(0, attack - member.leapPenalty);
  defense = Math.max(0, defense - member.leapPenalty);
  for (const e of unit.effects) {
    if (e.type === 'general' && e.stat === 'intellect' && e.chessman === member.chessman) {
      intellect += generalAbilityEffect('intellect', e.grade).intellect;
    }
    // 성좌의 지혜 [원작] 팀 전체 지력 +3
    if (e.type === 'star-wisdom') intellect += 3;
  }
  return { ...base, move, attack, defense, intellect };
}

export function effectiveTeam(state: GameState, unit: UnitState): Team {
  return { members: unit.members.map((m) => ({ chessman: effectiveChessman(state, unit, m), slot: m.slot })) };
}

/** 전투에서 주사위를 굴리는 팀원: 솔로는 그 자신, 아니면 공격·방어 자리 */
export function rollerOf(unit: UnitState, side: Side): MemberState {
  if (unit.members.length === 1) return unit.members[0];
  const slot = side === 'attacker' ? 'attack' : 'defense';
  const m = unit.members.find((x) => x.slot === slot);
  if (!m) throw new Error(`${unit.id}: ${slot} 자리가 비었습니다`);
  return m;
}

export function combatantForUnit(state: GameState, unit: UnitState, side: Side, mirrorSpear: boolean, name: string): Combatant {
  const team = effectiveTeam(state, unit);
  const roller = rollerOf(unit, side);
  const role = side === 'attacker' ? 'attack' : 'defense';
  let extraDice = 0;
  let flatBonus = 0;
  let intellectBonus = 0;
  let fixedTotal: number | null = null;
  for (const e of unit.effects) {
    if (e.type === 'general' && e.chessman === roller.chessman && e.stat === role) {
      const g = generalAbilityEffect(e.stat, e.grade);
      extraDice += g.extraDice;
      flatBonus += g.flat;
    }
    if (e.type === 'fixed' && e.chessman === roller.chessman && e.role === role) fixedTotal = e.value;
  }
  // 참모의 지휘봉 [원작·개선] 솔로 공격 / 2인 방어 / 3인 지력 +1
  const rings = state.players[unit.owner].sageRings;
  if (rings > 0) {
    const n = unit.members.length;
    if (n === 1 && side === 'attacker') extraDice += rings;
    if (n === 2 && side === 'defender') extraDice += rings;
    if (n === 3) intellectBonus += rings;
  }
  return combatantFromTeam(team, side, { name, extraDice, flatBonus, intellectBonus, fixedTotal, mirrorSpear });
}

export function moveOptionsForUnit(state: GameState, unit: UnitState): MoveOptions {
  let extraDice = 0;
  let flatBonus = 0;
  for (const e of unit.effects) {
    if (e.type === 'general' && e.stat === 'move') {
      const g = generalAbilityEffect('move', e.grade);
      extraDice += g.extraDice;
      flatBonus += g.flat;
    }
  }
  // 전령의 군화 [원작] 이동 주사위 +1
  if (hasPlayerEffect(state.players[unit.owner], 'gale-boots')) extraDice += 1;
  return { extraDice, flatBonus, luck: unit.luck, mapAttribute: state.attribute };
}
