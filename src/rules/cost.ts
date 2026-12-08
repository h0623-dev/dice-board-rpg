import { statSum } from './data/chessmen';
import type { ChessmanDef } from './types';

/**
 * 소환수치 [제안: 원작 노멀 61종 데이터에 맞춘 식]
 * 18 × (이동+공격+방어+지력) + 3, 이동 2면 +4,
 * 등급 보정: D −29 / C·B 0 / A +12 / 전용·카드형 +20
 */
export function summonCost(c: ChessmanDef): number {
  let cost = 18 * statSum(c) + 3;
  if (c.move === 2) cost += 4;
  const a = c.ability;
  if (a.kind === 'general') {
    if (a.grade === 'D') cost -= 29;
    else if (a.grade === 'A') cost += 12;
  } else {
    cost += 20;
  }
  return cost;
}

/** 방장이 정한 상한은 체스맨 1장당 적용 [원작]. null = 무제한 */
export function withinCap(c: ChessmanDef, cap: number | null): boolean {
  return cap === null || summonCost(c) <= cap;
}
