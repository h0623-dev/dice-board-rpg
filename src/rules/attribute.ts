import type { Attribute } from './types';

/** 대립 속성 [원작] */
export const OPPOSITE: Record<Attribute, Attribute> = {
  sword: 'cup',
  cup: 'sword',
  wand: 'disk',
  disk: 'wand',
  none: 'none',
};

/** 검 맵: 검 체스맨 공격 +2 / 성배 맵: 검 체스맨 공격 −2 [원작] */
export function attackAttributeBonus(map: Attribute, unit: Attribute): number {
  if (unit !== 'sword') return 0;
  if (map === 'sword') return 2;
  if (map === 'cup') return -2;
  return 0;
}

/** 지팡이 맵: 지팡이 체스맨 방어 +2 / 원반 맵: 지팡이 체스맨 방어 −2 [원작] */
export function defenseAttributeBonus(map: Attribute, unit: Attribute): number {
  if (unit !== 'wand') return 0;
  if (map === 'wand') return 2;
  if (map === 'disk') return -2;
  return 0;
}

/** 성배 맵: 성배 체스맨 지력 보조 +2 / 검 맵: 성배 체스맨 지력 보조 −2 [원작] */
export function intellectAttributeBonus(map: Attribute, unit: Attribute): number {
  if (unit !== 'cup') return 0;
  if (map === 'cup') return 2;
  if (map === 'sword') return -2;
  return 0;
}

/** 원반 맵: 원반 공격수 이동 +2 / 지팡이 맵: 원반 공격수 이동 −2 [원작] */
export function moveAttributeBonus(map: Attribute, unit: Attribute): number {
  if (unit !== 'disk') return 0;
  if (map === 'disk') return 2;
  if (map === 'wand') return -2;
  return 0;
}
