import { attackAttributeBonus, defenseAttributeBonus, intellectAttributeBonus } from './attribute';
import type { KeeperDef } from './data/keepers';
import type { Rng } from './rng';
import { attackUnit, defenseUnit, intellectUnit } from './team';
import type { Attribute, ItemId, Side, Team } from './types';

/** 차이가 이 값 이상이면 진 쪽은 출발점으로 [원작] */
export const START_RETURN_DIFF = 7;

/** 전투 한쪽의 판정 재료 */
export interface Combatant {
  name: string;
  /** 굴리는 6면체 수: 공격 측은 공격 자리의 공격, 방어 측은 방어 자리의 방어 */
  dice: number;
  /** 주사위를 굴리는 체스맨의 속성 */
  slotAttribute: Attribute;
  /** 3인 팀 지력 자리의 지력 (없으면 0) */
  intellect: number;
  intellectAttribute: Attribute | null;
  /** 공격·방어 어빌리티 A(+2)·B(+1) */
  extraDice: number;
  /** 공격·방어 어빌리티 C(+4) */
  flatBonus: number;
  /** 불괴의 성벽·파쇄 일격(24), 흑철의 위엄(30/18) */
  fixedTotal: number | null;
  /** 노획한 창 사용 */
  mirrorSpear: boolean;
  isKeeper: boolean;
}

export interface CombatantOptions {
  name?: string;
  extraDice?: number;
  flatBonus?: number;
  /** 지력 어빌리티 A(+4)·B(+3)·C(+2), 성좌의 지혜(+3) */
  intellectBonus?: number;
  fixedTotal?: number | null;
  mirrorSpear?: boolean;
}

export function combatantFromTeam(team: Team, side: Side, opts: CombatantOptions = {}): Combatant {
  const unit = side === 'attacker' ? attackUnit(team) : defenseUnit(team);
  const support = intellectUnit(team);
  return {
    name: opts.name ?? unit.name,
    dice: side === 'attacker' ? unit.attack : unit.defense,
    slotAttribute: unit.attribute,
    intellect: support ? support.intellect + (opts.intellectBonus ?? 0) : 0,
    intellectAttribute: support ? support.attribute : null,
    extraDice: opts.extraDice ?? 0,
    flatBonus: opts.flatBonus ?? 0,
    fixedTotal: opts.fixedTotal ?? null,
    mirrorSpear: opts.mirrorSpear ?? false,
    isKeeper: false,
  };
}

export function combatantFromKeeper(k: KeeperDef): Combatant {
  return {
    name: k.name,
    dice: k.defense,
    slotAttribute: k.attribute,
    intellect: 0,
    intellectAttribute: null,
    extraDice: 0,
    flatBonus: 0,
    fixedTotal: null,
    mirrorSpear: false,
    isKeeper: true,
  };
}

/**
 * 양측이 굴릴 주사위 수 (최소 1).
 * 노획한 창 [원작]: 상대 주사위 수의 절반(내림)을 추가. 양측 모두 쓰면 공격 측이 먼저 계산.
 */
export function battleDiceCounts(a: Combatant, d: Combatant): Record<Side, number> {
  let attacker = Math.max(1, a.dice + a.extraDice);
  let defender = Math.max(1, d.dice + d.extraDice);
  if (a.mirrorSpear) attacker += Math.floor(defender / 2);
  if (d.mirrorSpear) defender += Math.floor(attacker / 2);
  return { attacker, defender };
}

export interface SideRoll {
  dice: number[];
  /** 낙인으로 제거된 주사위 위치 */
  removed: number[];
  /** 최종값에 더한 지력 보조 (속성 보정 반영, 최소 0) */
  intellect: number;
  /** 주사위를 굴린 체스맨의 속성 보정 */
  attribute: number;
  flat: number;
  fixed: number | null;
  /** 현재 최종값 (카드 효과 반영) */
  total: number;
}

/** 결과를 본 뒤 쓰는 카드 [원작] */
export type PostCard = Extract<ItemId, 'swap' | 'deny' | 'odd-brand' | 'even-brand' | 'mutual-ruin'>;

export const POST_CARDS: readonly PostCard[] = ['swap', 'deny', 'odd-brand', 'even-brand', 'mutual-ruin'];

export interface BattleRoll {
  mapAttribute: Attribute;
  attacker: SideRoll;
  defender: SideRoll;
  swapped: boolean;
  voided: boolean;
  mutualRuin: boolean;
  /** 전투마다 한 장 [원작] */
  cards: Record<Side, PostCard | null>;
}

export function otherSide(side: Side): Side {
  return side === 'attacker' ? 'defender' : 'attacker';
}

function sideRoll(c: Combatant, dice: number[], side: Side, map: Attribute): SideRoll {
  const attribute = side === 'attacker' ? attackAttributeBonus(map, c.slotAttribute) : defenseAttributeBonus(map, c.slotAttribute);
  // [제안] 속성 감점으로 지력 보조가 음수가 되지는 않음
  const intellect = c.intellect > 0 ? Math.max(0, c.intellect + intellectAttributeBonus(map, c.intellectAttribute ?? 'none')) : 0;
  const sum = dice.reduce((x, y) => x + y, 0);
  const total = c.fixedTotal ?? sum + intellect + attribute + c.flatBonus;
  return { dice: [...dice], removed: [], intellect, attribute, flat: c.flatBonus, fixed: c.fixedTotal, total };
}

/** 정해진 주사위 눈으로 판정을 만든다 (테스트·리플레이·서버 검증용) */
export function buildBattleRoll(a: Combatant, d: Combatant, map: Attribute, attackerDice: number[], defenderDice: number[]): BattleRoll {
  return {
    mapAttribute: map,
    attacker: sideRoll(a, attackerDice, 'attacker', map),
    defender: sideRoll(d, defenderDice, 'defender', map),
    swapped: false,
    voided: false,
    mutualRuin: false,
    cards: { attacker: null, defender: null },
  };
}

export function rollBattle(rng: Rng, a: Combatant, d: Combatant, map: Attribute): BattleRoll {
  const n = battleDiceCounts(a, d);
  return buildBattleRoll(a, d, map, rng.dice(n.attacker, 6), rng.dice(n.defender, 6));
}

/** 결과 후 카드는 지고 있는 쪽이 먼저 [제안]. 동점이면 null (다시 굴림) */
export function firstToAct(roll: BattleRoll): Side | null {
  if (roll.attacker.total === roll.defender.total) return null;
  return roll.attacker.total < roll.defender.total ? 'attacker' : 'defender';
}

export interface CardResult {
  roll: BattleRoll;
  /** 효과가 실제로 발동했는가 (조건이 안 맞아도 카드는 소모) */
  applied: boolean;
  note: string;
}

function cloneRoll(r: BattleRoll): BattleRoll {
  return {
    ...r,
    attacker: { ...r.attacker, dice: [...r.attacker.dice], removed: [...r.attacker.removed] },
    defender: { ...r.defender, dice: [...r.defender.dice], removed: [...r.defender.removed] },
    cards: { ...r.cards },
  };
}

export function applyPostCard(roll: BattleRoll, by: Side, card: PostCard): CardResult {
  if (roll.voided || roll.mutualRuin) throw new Error('이미 끝난 전투입니다');
  if (roll.cards[by]) throw new Error('전투마다 카드는 한 장만 쓸 수 있습니다');
  const r = cloneRoll(roll);
  r.cards[by] = card;
  const me = r[by];
  const opp = r[otherSide(by)];

  switch (card) {
    case 'swap': {
      const t = r.attacker.total;
      r.attacker.total = r.defender.total;
      r.defender.total = t;
      r.swapped = !r.swapped;
      return { roll: r, applied: true, note: `진지 교대: ${r.attacker.total} : ${r.defender.total}` };
    }
    case 'deny': {
      if (opp.total > me.total) {
        r.voided = true;
        return { roll: r, applied: true, note: '방패벽: 상대가 높아 전투 무효' };
      }
      return { roll: r, applied: false, note: '방패벽: 상대가 높지 않아 효과 없음' };
    }
    case 'odd-brand':
    case 'even-brand': {
      const wantOdd = card === 'odd-brand';
      const label = wantOdd ? '홀수 저격' : '짝수 저격';
      // [제안] 고정값(불괴의 성벽 등)에는 낙인이 통하지 않음
      if (opp.fixed !== null) return { roll: r, applied: false, note: `${label}: 상대 최종값이 고정이라 효과 없음` };
      const isOdd = Math.abs(opp.total) % 2 === 1;
      if (isOdd !== wantOdd) {
        return { roll: r, applied: false, note: `${label}: 상대 ${opp.total}은 ${isOdd ? '홀수' : '짝수'}라 효과 없음` };
      }
      let i = opp.dice.length - 1;
      while (i >= 0 && opp.removed.includes(i)) i--;
      if (i < 0) return { roll: r, applied: false, note: `${label}: 제거할 주사위가 없음` };
      opp.removed.push(i);
      opp.total -= opp.dice[i];
      return { roll: r, applied: true, note: `${label}: 마지막 주사위 ${opp.dice[i]} 제거 → ${opp.total}` };
    }
    case 'mutual-ruin': {
      r.mutualRuin = true;
      return { roll: r, applied: true, note: '결사 돌격: 양쪽 모두 출발점으로' };
    }
  }
  throw new Error(`알 수 없는 카드: ${String(card)}`);
}

export type BattleOutcome =
  | { kind: 'void' }
  | { kind: 'mutual-ruin' }
  | { kind: 'tie' }
  | { kind: 'win'; winner: Side; loser: Side; diff: number; loserToStart: boolean };

/**
 * 판정 [원작]
 * 높은 쪽 승리, 동점이면 다시 굴림, 진 쪽은 차이만큼 후퇴, 차이 7 이상이면 출발점.
 */
export function judgeBattle(roll: BattleRoll): BattleOutcome {
  if (roll.voided) return { kind: 'void' };
  if (roll.mutualRuin) return { kind: 'mutual-ruin' };
  const { attacker, defender } = roll;
  if (attacker.total === defender.total) return { kind: 'tie' };
  const winner: Side = attacker.total > defender.total ? 'attacker' : 'defender';
  const diff = Math.abs(attacker.total - defender.total);
  return { kind: 'win', winner, loser: otherSide(winner), diff, loserToStart: diff >= START_RETURN_DIFF };
}

/** n개 6면체 합의 분포 (합 → 경우의 수 비율) */
function diceSumDist(n: number): Map<number, number> {
  let dist = new Map<number, number>([[0, 1]]);
  for (let i = 0; i < n; i++) {
    const next = new Map<number, number>();
    for (const [s, p] of dist) for (let f = 1; f <= 6; f++) next.set(s + f, (next.get(s + f) ?? 0) + p / 6);
    dist = next;
  }
  return dist;
}

function totalDist(c: Combatant, dice: number, side: Side, map: Attribute): Map<number, number> {
  const zero = buildBattleRoll(c, c, map, [], [])[side].total;
  if (c.fixedTotal !== null) return new Map([[c.fixedTotal, 1]]);
  const out = new Map<number, number>();
  for (const [s, p] of diceSumDist(dice)) out.set(s + zero, p);
  return out;
}

/**
 * 마지막 판정의 차이(공격 - 방어)마다 확률. 0은 없음: 동점은 엔진과 같게 다시 굴림
 * (노획한 창은 다시 굴릴 때 사라지고, 고정값끼리 같으면 고정 없이 주사위로 겨룸)
 */
export function battleDiffs(attacker: Combatant, defender: Combatant, map: Attribute): Map<number, number> {
  const n = battleDiceCounts(attacker, defender);
  const out = new Map<number, number>();
  let tie = 0;
  for (const [x, px] of totalDist(attacker, n.attacker, 'attacker', map))
    for (const [y, py] of totalDist(defender, n.defender, 'defender', map)) {
      if (x === y) tie += px * py;
      else out.set(x - y, (out.get(x - y) ?? 0) + px * py);
    }
  if (tie === 0) return out;
  const plain = attacker.fixedTotal !== null && defender.fixedTotal !== null;
  if (plain || attacker.mirrorSpear || defender.mirrorSpear) {
    const again = (c: Combatant): Combatant => ({ ...c, mirrorSpear: false, fixedTotal: plain ? null : c.fixedTotal });
    for (const [d, p] of battleDiffs(again(attacker), again(defender), map)) out.set(d, (out.get(d) ?? 0) + p * tie);
    return out;
  }
  for (const [d, p] of out) out.set(d, p / (1 - tie));
  return out;
}

/**
 * 공격 쪽이 이길 확률 어림 [제안: 화면 도움말용]. 굴림과 속성·지력·고정값만 보고,
 * 앞으로 낼 전투 카드 같은 판 도중 변수는 넣지 않음. 동점은 다시 굴리므로 빼고 셈.
 */
export function winChance(attacker: Combatant, defender: Combatant, map: Attribute): number {
  let win = 0;
  for (const [d, p] of battleDiffs(attacker, defender, map)) if (d > 0) win += p;
  return Math.min(1, win);
}

/** 전투 계산 [제안 2026-12-17]: 규칙 안내에서 주사위 수·지력만으로 공격 쪽이 이길 확률 (속성·카드·어빌리티 빼고) */
export function plainWinChance(atkDice: number, atkIntellect: number, defDice: number, defIntellect: number): number {
  const side = (dice: number, intellect: number): Combatant => ({
    name: '',
    dice,
    slotAttribute: 'none',
    intellect,
    intellectAttribute: intellect > 0 ? 'none' : null,
    extraDice: 0,
    flatBonus: 0,
    fixedTotal: null,
    mirrorSpear: false,
    isKeeper: false,
  });
  return winChance(side(atkDice, atkIntellect), side(defDice, defIntellect), 'none');
}

/**
 * 체스맨 혼자 맞대결 [제안 2026-12-17, 도감 비교 창용]: a가 공격하고 b가 막을 때 a가 이길 확률.
 * 혼자라 지원 자리(지력)는 없고, 속성 없는 칸에서, 어빌리티·전투 카드는 빼고 셈.
 */
export function duelChance(a: { name: string; attack: number; attribute: Attribute }, b: { name: string; defense: number; attribute: Attribute }): number {
  const side = (name: string, dice: number, attribute: Attribute): Combatant => ({
    name,
    dice,
    slotAttribute: attribute,
    intellect: 0,
    intellectAttribute: null,
    extraDice: 0,
    flatBonus: 0,
    fixedTotal: null,
    mirrorSpear: false,
    isKeeper: false,
  });
  return winChance(side(a.name, a.attack, a.attribute), side(b.name, b.defense, b.attribute), 'none');
}
