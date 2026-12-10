import { UNIQUE_ABILITIES, generalAbilityEffect, item, summonCost, type ChessmanDef } from '../rules';
import { STAT_NAMES } from './theme';

/** 도감·상세 화면에 쓰는 체스맨 설명 글 (규칙 데이터에서 만듦) */

export const TIER_NAMES: Record<ChessmanDef['tier'], string> = { basic: '기본형', normal: '일반', hero: '영웅', monster: '마물' };

export function rankLabel(c: ChessmanDef): string {
  if (c.tier === 'normal' && c.ability.kind === 'general') return `일반 ${c.ability.grade}`;
  return TIER_NAMES[c.tier];
}

export function abilityText(c: ChessmanDef): { name: string; summary: string } {
  const ab = c.ability;
  if (ab.kind === 'unique') return UNIQUE_ABILITIES[ab.id];
  if (ab.kind === 'card') return { name: item(ab.item).name, summary: item(ab.item).summary };
  const e = generalAbilityEffect(ab.stat, ab.grade);
  const stat = STAT_NAMES[ab.stat];
  const what = e.intellect ? `지력 +${e.intellect}` : e.extraDice ? `${stat} 주사위 +${e.extraDice}` : `${stat} 최종값 +${e.flat}`;
  return { name: `${stat} ${ab.grade}`, summary: `${ab.stat === 'move' ? '팀 전체 ' : ''}${what}, ${e.turns}턴` };
}

export function moveDiceText(c: ChessmanDef): string {
  return c.move === 2 ? '4면체 2개' : '6면체 1개';
}

export function costOf(c: ChessmanDef): number {
  return summonCost(c);
}
