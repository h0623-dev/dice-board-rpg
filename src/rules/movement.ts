import { moveAttributeBonus } from './attribute';
import type { Rng } from './rng';
import { attackUnit, baseMoveDice } from './team';
import type { Attribute, Team } from './types';

/** 어빌리티·아이템으로 늘려도 이동 주사위는 최대 4개 [원작] */
export const MAX_MOVE_DICE = 4;

/** 행운 칸 = 높은 눈, 불운 칸 = 낮은 눈 [원작] */
export type Luck = 'high' | 'low' | null;

export interface MoveOptions {
  /** 이동 A(+2)·B(+1), 전령의 군화(+1) 등 */
  extraDice?: number;
  /** 이동 C·D(+4) 등 */
  flatBonus?: number;
  luck?: Luck;
  mapAttribute?: Attribute;
}

export interface MoveRoll {
  dice: number[];
  sides: 4 | 6;
  attributeBonus: number;
  flatBonus: number;
  /** 최소 1 */
  total: number;
}

export function moveDiceFor(team: Team, extraDice = 0): { count: number; sides: 4 | 6 } {
  const base = baseMoveDice(team);
  return { count: Math.min(MAX_MOVE_DICE, base.count + Math.max(0, extraDice)), sides: base.sides };
}

/** 행운: 6면 4~6, 4면 3~4 / 불운: 6면 1~3, 4면 1~2 [원작] */
export function rollLuckDie(rng: Rng, sides: 4 | 6, luck: Luck): number {
  if (!luck) return rng.die(sides);
  const half = sides / 2;
  return luck === 'high' ? rng.int(half + 1, sides) : rng.int(1, half);
}

export function movementFromDice(team: Team, dice: number[], sides: 4 | 6, opts: MoveOptions = {}): MoveRoll {
  const attributeBonus = moveAttributeBonus(opts.mapAttribute ?? 'none', attackUnit(team).attribute);
  const flatBonus = opts.flatBonus ?? 0;
  const sum = dice.reduce((a, b) => a + b, 0);
  return { dice, sides, attributeBonus, flatBonus, total: Math.max(1, sum + attributeBonus + flatBonus) };
}

export function rollMovement(rng: Rng, team: Team, opts: MoveOptions = {}): MoveRoll {
  const { count, sides } = moveDiceFor(team, opts.extraDice ?? 0);
  const dice = Array.from({ length: count }, () => rollLuckDie(rng, sides, opts.luck ?? null));
  return movementFromDice(team, dice, sides, opts);
}
