import type { ChessmanDef, Grade, Stat, UniqueAbilityId } from './types';

export const GAUGE_FULL = 100;

/** 전진 1칸당 게이지 충전량 [제안: 원작은 '종류별로 다름'만 확인] */
export const GAUGE_PER_TILE: Record<Grade, number> = { D: 10, C: 8, B: 7, A: 6 };
export const UNIQUE_GAUGE_PER_TILE = 5;
/** 원작 GS(흑태자)가 가장 느렸던 점을 반영 */
export const SLOWEST_GAUGE_PER_TILE = 4;

export function gaugePerTile(c: ChessmanDef): number {
  const a = c.ability;
  if (a.kind === 'general') return GAUGE_PER_TILE[a.grade];
  if (a.kind === 'unique' && a.id === 'black-iron') return SLOWEST_GAUGE_PER_TILE;
  return UNIQUE_GAUGE_PER_TILE;
}

export function clampGauge(value: number): number {
  return Math.max(0, Math.min(GAUGE_FULL, value));
}

export function chargeGauge(current: number, c: ChessmanDef, tiles: number): number {
  return clampGauge(current + gaugePerTile(c) * Math.max(0, tiles));
}

export interface GeneralEffect {
  /** 주사위 추가 (공격·방어·이동) */
  extraDice: number;
  /** 최종값 추가 */
  flat: number;
  /** 지력 추가 */
  intellect: number;
  /** 지속 턴 */
  turns: number;
}

const effect = (extraDice: number, flat: number, intellect: number, turns: number): GeneralEffect => ({ extraDice, flat, intellect, turns });

/**
 * 일반 어빌리티 효과 [원작]
 * 공격·방어: A 주사위 +2(1턴) / B +1(2턴) / C 최종값 +4(3턴)
 * 이동(팀 전체): A +2(1턴) / B +1(2턴) / C +4(3턴) / D +4(1턴)
 * 지력: A +4(1턴) / B +3(2턴) / C +2(3턴)
 */
export function generalAbilityEffect(stat: Stat, grade: Grade): GeneralEffect {
  if (stat === 'intellect') {
    if (grade === 'A') return effect(0, 0, 4, 1);
    if (grade === 'B') return effect(0, 0, 3, 2);
    if (grade === 'C') return effect(0, 0, 2, 3);
  } else {
    if (grade === 'A') return effect(2, 0, 0, 1);
    if (grade === 'B') return effect(1, 0, 0, 2);
    if (grade === 'C') return effect(0, 4, 0, 3);
    if (grade === 'D' && stat === 'move') return effect(0, 4, 0, 1);
  }
  throw new Error(`없는 어빌리티: ${stat} ${grade}`);
}

export interface UniqueAbilityDef {
  name: string;
  summary: string;
}

/** 전용 어빌리티 [원작 효과, 이름 새로] */
export const UNIQUE_ABILITIES: Record<UniqueAbilityId, UniqueAbilityDef> = {
  'flash-leap': { name: '섬광 도약', summary: '앞으로 1~15칸 랜덤 이동, 대신 게임 끝까지 공·방 주사위 −1' },
  'star-wisdom': { name: '성좌의 지혜', summary: '팀 전체 지력 +3 (2턴)' },
  'unbreakable-wall': { name: '불괴의 성벽', summary: '방어 최종값 24 고정 (2턴)' },
  'shatter-strike': { name: '파쇄 일격', summary: '공격 최종값 24 고정 (2턴)' },
  'dimension-walk': { name: '차원 보행', summary: '팀 전체 1~6칸 원하는 만큼 이동' },
  shortcut: { name: '지름길', summary: '팀 전체 1~4칸 원하는 만큼 이동' },
  'black-iron': { name: '흑철의 위엄', summary: '공격 최종값 30 고정 (2턴), 방어 최종값 18 고정 (1턴)' },
  gatekeeper: { name: '문지기', summary: '3턴 동안 내 칸에 멈춘 팀과 무조건 전투' },
  raider: { name: '약탈자', summary: '3턴 동안 이동 중 처음 만난 팀과 무조건 전투' },
};

/** 고정 최종값 어빌리티 [원작] */
export const FIXED_TOTALS = {
  unbreakableWall: 24,
  shatterStrike: 24,
  blackIronAttack: 30,
  blackIronDefense: 18,
} as const;

/** 섬광 도약 [원작] 1~15칸 랜덤 전진 */
export const FLASH_LEAP_RANGE = { min: 1, max: 15 } as const;
