import type { BattleRoll } from '../rules';

/**
 * 승부를 가르는 마지막 주사위 [제안 2026-12-31]: 방어 쪽 마지막 주사위 하나로 이길 수도 질 수도 있으면
 * 그 주사위만 천천히 굴리고, 몇이 나와야 하는지 보여 줌. 결과에는 영향이 없고 보여 주는 방식만 다름.
 */
export interface Clutch {
  /** 이 눈부터 방어 쪽이 이김 (7이면 이길 수는 없고 비길 수만 있음) */
  need: number;
  /** 이 눈이면 비김 (다시 굴림). 없으면 null */
  tie: number | null;
}

/** 마지막 주사위로 승패가 갈리면 그 조건, 이미 정해졌으면 null */
export function clutchOf(r: BattleRoll): Clutch | null {
  const { attacker, defender } = r;
  const last = defender.dice.at(-1);
  if (last === undefined || attacker.fixed !== null || defender.fixed !== null) return null;
  // 카드로 빠지거나 눈이 바뀐 주사위가 있으면 셈이 달라지므로 넘어감
  if (defender.removed.length || attacker.removed.length || last < 1 || last > 6) return null;
  const even = attacker.total - (defender.total - last);
  if (even < 1 || even > 6) return null;
  return { need: even + 1, tie: even };
}

/** 마지막 주사위 위에 띄우는 한 줄 */
export function clutchText(c: Clutch, defender: string): string {
  if (c.need > 6) return `${defender}, 6이 나와야 다시 굴린다!`;
  return c.need === 6 ? `${defender}, 6이 나오면 이긴다!` : `${defender}, ${c.need} 이상이면 이긴다!`;
}
