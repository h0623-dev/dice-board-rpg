import { describe, expect, it } from 'vitest';
import {
  Rng,
  applyPostCard,
  battleDiceCounts,
  buildBattleRoll,
  chessman,
  combatantFromKeeper,
  combatantFromTeam,
  crossroadsEffect,
  firstToAct,
  judgeBattle,
  keeper,
  rollBattle,
  rollCrossroads,
  rollJailEscape,
  rollManaTrial,
  type Team,
} from '../src/rules';

const team = (...ids: string[]): Team => {
  const slots = ['attack', 'defense', 'intellect'] as const;
  return { members: ids.map((id, i) => ({ chessman: chessman(id), slot: slots[i] })) };
};

// 시안 페이지의 전투 예시: 라겐(검, 공격 3) + 벨크 + 토안(성배, 지력 3) vs 에스카 + 그라움(방어 4), 맵 속성 검
const attacker = combatantFromTeam(team('ragen', 'belk', 'toan'), 'attacker');
const defender = combatantFromTeam(team('escar', 'graum'), 'defender');

describe('전투 판정', () => {
  it('공격 자리 공격 수 vs 방어 자리 방어 수만큼 굴린다', () => {
    expect(battleDiceCounts(attacker, defender)).toEqual({ attacker: 3, defender: 4 });
  });

  it('지력 보조와 속성 보정을 더한다 (16 : 13)', () => {
    const roll = buildBattleRoll(attacker, defender, 'sword', [5, 2, 6], [4, 3, 5, 1]);
    // 주사위 13 + 지력 (3 − 성배 2) + 검 속성 2
    expect(roll.attacker.intellect).toBe(1);
    expect(roll.attacker.attribute).toBe(2);
    expect(roll.attacker.total).toBe(16);
    expect(roll.defender.total).toBe(13);
    expect(firstToAct(roll)).toBe('defender');
    expect(judgeBattle(roll)).toEqual({ kind: 'win', winner: 'attacker', loser: 'defender', diff: 3, loserToStart: false });
  });

  it('짝수 저격: 상대 최종값이 짝수면 마지막 주사위를 지운다', () => {
    const roll = buildBattleRoll(attacker, defender, 'sword', [5, 2, 6], [4, 3, 5, 1]);
    const r = applyPostCard(roll, 'defender', 'even-brand');
    expect(r.applied).toBe(true);
    expect(r.roll.attacker.total).toBe(10);
    expect(r.roll.attacker.removed).toEqual([2]);
    expect(judgeBattle(r.roll)).toMatchObject({ kind: 'win', winner: 'defender', diff: 3 });
    // 원본은 바뀌지 않는다
    expect(roll.attacker.total).toBe(16);
  });

  it('홀수 저격은 상대가 짝수면 효과 없이 소모된다', () => {
    const roll = buildBattleRoll(attacker, defender, 'sword', [5, 2, 6], [4, 3, 5, 1]);
    const r = applyPostCard(roll, 'defender', 'odd-brand');
    expect(r.applied).toBe(false);
    expect(r.roll.cards.defender).toBe('odd-brand');
    expect(r.roll.attacker.total).toBe(16);
  });

  it('진지 교대는 양측 최종값을 교환한다', () => {
    const roll = buildBattleRoll(attacker, defender, 'sword', [5, 2, 6], [4, 3, 5, 1]);
    const r = applyPostCard(roll, 'defender', 'swap');
    expect([r.roll.attacker.total, r.roll.defender.total]).toEqual([13, 16]);
    expect(r.roll.swapped).toBe(true);
    // 응수로 다시 진지 교대
    const back = applyPostCard(r.roll, 'attacker', 'swap');
    expect([back.roll.attacker.total, back.roll.defender.total]).toEqual([16, 13]);
  });

  it('방패벽은 상대가 높을 때만 전투를 무효로 한다', () => {
    const roll = buildBattleRoll(attacker, defender, 'sword', [5, 2, 6], [4, 3, 5, 1]);
    expect(applyPostCard(roll, 'attacker', 'deny').applied).toBe(false);
    const r = applyPostCard(roll, 'defender', 'deny');
    expect(r.applied).toBe(true);
    expect(judgeBattle(r.roll)).toEqual({ kind: 'void' });
    expect(() => applyPostCard(r.roll, 'attacker', 'swap')).toThrow();
  });

  it('결사 돌격은 양쪽 모두 출발점', () => {
    const roll = buildBattleRoll(attacker, defender, 'sword', [5, 2, 6], [4, 3, 5, 1]);
    expect(judgeBattle(applyPostCard(roll, 'defender', 'mutual-ruin').roll)).toEqual({ kind: 'mutual-ruin' });
  });

  it('전투마다 한쪽은 카드 한 장만', () => {
    const roll = buildBattleRoll(attacker, defender, 'sword', [5, 2, 6], [4, 3, 5, 1]);
    const r = applyPostCard(roll, 'defender', 'odd-brand');
    expect(() => applyPostCard(r.roll, 'defender', 'swap')).toThrow();
  });

  it('차이 7 이상이면 진 쪽은 출발점', () => {
    const roll = buildBattleRoll(attacker, defender, 'none', [6, 6, 6], [1, 1, 1, 1]);
    // 18 + 지력 3 = 21 vs 4
    expect(judgeBattle(roll)).toEqual({ kind: 'win', winner: 'attacker', loser: 'defender', diff: 17, loserToStart: true });
  });

  it('동점이면 다시 굴린다', () => {
    const solo = combatantFromTeam(team('ragen'), 'attacker');
    const def = combatantFromTeam(team('belk'), 'defender');
    const roll = buildBattleRoll(solo, def, 'none', [3, 3, 3], [4, 4, 1]);
    expect(firstToAct(roll)).toBeNull();
    expect(judgeBattle(roll)).toEqual({ kind: 'tie' });
  });

  it('솔로는 자기 공격·방어로 싸우고 지력 보조가 없다', () => {
    const solo = combatantFromTeam(team('bardos'), 'defender');
    expect(solo.dice).toBe(3);
    expect(solo.intellect).toBe(0);
  });

  it('노획한 창: 상대 주사위 절반(내림) 추가, 양측 사용 시 공격 측 먼저', () => {
    const a = combatantFromTeam(team('ragen'), 'attacker', { mirrorSpear: true });
    const d = combatantFromTeam(team('escar', 'graum'), 'defender');
    expect(battleDiceCounts(a, d)).toEqual({ attacker: 5, defender: 4 });
    const d2 = combatantFromTeam(team('escar', 'graum'), 'defender', { mirrorSpear: true });
    expect(battleDiceCounts(a, d2)).toEqual({ attacker: 5, defender: 6 });
  });

  it('고정 최종값(불괴의 성벽 24)에는 낙인이 통하지 않는다', () => {
    const d = combatantFromTeam(team('graum'), 'defender', { fixedTotal: 24 });
    const roll = buildBattleRoll(attacker, d, 'none', [1, 1, 1], [1, 1, 1, 1]);
    expect(roll.defender.total).toBe(24);
    expect(applyPostCard(roll, 'attacker', 'even-brand').applied).toBe(false);
  });

  it('지팡이 맵의 지팡이 방어 +2, 수문장도 속성 보정을 받는다', () => {
    const k = combatantFromKeeper(keeper('abyss-knight'));
    const roll = buildBattleRoll(attacker, k, 'wand', [1, 1, 1], [1, 1, 1, 1]);
    expect(roll.defender.attribute).toBe(2);
    expect(roll.defender.total).toBe(6);
  });

  it('굴린 전투는 같은 시드면 같은 결과', () => {
    const a = rollBattle(new Rng(11), attacker, defender, 'sword');
    const b = rollBattle(new Rng(11), attacker, defender, 'sword');
    expect(a).toEqual(b);
    expect(a.attacker.dice).toHaveLength(3);
    expect(a.defender.dice).toHaveLength(4);
  });
});

describe('판정 칸', () => {
  it('생사의 갈림길: 차이 1 → 3칸, 2 → 6칸, 3 이상 → 출발점', () => {
    expect(crossroadsEffect(0)).toEqual({ kind: 'none' });
    expect(crossroadsEffect(1)).toEqual({ kind: 'back', steps: 3 });
    expect(crossroadsEffect(2)).toEqual({ kind: 'back', steps: 6 });
    expect(crossroadsEffect(3)).toEqual({ kind: 'start' });
    const rng = new Rng(21);
    for (let i = 0; i < 200; i++) {
      const r = rollCrossroads(rng);
      expect(r.dice[1]).toBeLessThanOrEqual(r.dice[0]);
      expect(r.diff).toBe(r.dice[0] - r.dice[1]);
    }
  });

  it('감옥: 두 주사위가 같을 때만 탈출', () => {
    const rng = new Rng(4);
    for (let i = 0; i < 200; i++) {
      const r = rollJailEscape(rng);
      expect(r.escaped).toBe(r.dice[0] === r.dice[1]);
    }
  });

  it('마력 시험: 지정 눈 개수 안에서 성공', () => {
    const rng = new Rng(8);
    for (let i = 0; i < 100; i++) {
      const r = rollManaTrial(rng, 2);
      expect(r.success).toBe(r.roll <= 2);
    }
    expect(rollManaTrial(new Rng(1), 0).success).toBe(false);
  });
});

describe('이길 확률 어림', () => {
  it('같은 조건이면 50%, 주사위·고정값이 많으면 높음, 0~1 사이', async () => {
    const { winChance } = await import('../src/rules');
    const base = { ...attacker, dice: 2, extraDice: 0, flatBonus: 0, intellect: 0, intellectAttribute: null, fixedTotal: null, slotAttribute: 'none' as const };
    const same = winChance(base, { ...base }, 'none');
    expect(same).toBeCloseTo(0.5, 5);
    const strong = winChance({ ...base, dice: 4 }, base, 'none');
    expect(strong).toBeGreaterThan(0.8);
    expect(winChance(base, { ...base, fixedTotal: 24 }, 'none')).toBe(0);
    expect(winChance({ ...base, fixedTotal: 24 }, base, 'none')).toBeCloseTo(1, 9);
    // 고정값끼리 같으면 고정 없이 주사위로 겨룸
    expect(winChance({ ...base, dice: 4, fixedTotal: 24 }, { ...base, fixedTotal: 24 }, 'none')).toBe(strong);
    const p = winChance(attacker, defender, 'none');
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThan(1);
  });

  it('몬테카를로 굴림과 대략 맞음', async () => {
    const { winChance, buildBattleRoll, judgeBattle, Rng } = await import('../src/rules');
    const rng = new Rng(7);
    const d6 = () => rng.die(6);
    let win = 0;
    let n = 0;
    while (n < 20000) {
      const a = Array.from({ length: Math.max(1, attacker.dice + attacker.extraDice) }, d6);
      const d = Array.from({ length: Math.max(1, defender.dice + defender.extraDice) }, d6);
      const out = judgeBattle(buildBattleRoll(attacker, defender, 'none', a, d));
      if (out.kind === 'tie') continue;
      n++;
      if (out.kind === 'win' && out.winner === 'attacker') win++;
    }
    expect(Math.abs(win / n - winChance(attacker, defender, 'none'))).toBeLessThan(0.02);
  });
});
