import { describe, expect, it } from 'vitest';
import {
  CHESSMEN,
  ITEMS,
  ITEM_IDS,
  KEEPERS,
  MAX_HAND,
  Rng,
  TILE_KINDS,
  addToHand,
  attackAttributeBonus,
  baseMoveDice,
  chargeGauge,
  chessman,
  dealStartingHand,
  defenseAttributeBonus,
  generalAbilityEffect,
  intellectAttributeBonus,
  manaTrialFaces,
  moveAttributeBonus,
  moveDiceFor,
  movementFromDice,
  rollLuckDie,
  rollMovement,
  statSum,
  summonCost,
  summonPool,
  validateTeam,
  withinCap,
  type Team,
} from '../src/rules';

const team = (...ids: string[]): Team => {
  const slots = ['attack', 'defense', 'intellect'] as const;
  return { members: ids.map((id, i) => ({ chessman: chessman(id), slot: slots[i] })) };
};

describe('난수', () => {
  it('같은 시드는 같은 결과를 낸다', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(a.dice(20, 6)).toEqual(b.dice(20, 6));
  });

  it('상태를 저장했다가 이어서 굴릴 수 있다', () => {
    const a = new Rng(7);
    a.dice(5, 6);
    const b = Rng.fromState(a.state);
    expect(a.dice(10, 6)).toEqual(b.dice(10, 6));
  });

  it('6면체는 1~6만 나오고 모든 눈이 나온다', () => {
    const rng = new Rng(1);
    const seen = new Set(rng.dice(600, 6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('체스맨 데이터와 소환수치', () => {
  it('기획서 4-5 표의 소환수치와 같다', () => {
    const expected: Record<string, number> = {
      'trainee-spear': 64,
      'trainee-shield': 64,
      'trainee-mage': 64,
      'trainee-scout': 68,
      escar: 111,
      ragen: 129,
      toan: 111,
      mirel: 151,
      belk: 129,
      orsi: 147,
      kay: 97,
      haran: 151,
      astel: 221,
      serin: 207,
      graum: 225,
      rokan: 203,
      nia: 225,
      bardos: 243,
      // 4-6 새 체스맨 (2026-12-11 확정)
      gren: 111,
      mariel: 115,
      ur: 111,
      sel: 111,
      dol: 115,
      vivian: 147,
      ophel: 147,
      giselle: 151,
      luciel: 207,
      bael: 203,
      'scorched-hand': 167,
      'belfry-gargoyle': 167,
      // 4-7 확장 49종 (2026-12-13)
      'trainee-archer': 64,
      'trainee-smith': 64,
      'trainee-medic': 64,
      'trainee-rider': 68,
      'trainee-lamplighter': 64,
      'brann': 111,
      'tessa': 115,
      'ivo': 93,
      'karn': 111,
      'selene': 151,
      'darro': 147,
      'mika': 129,
      'hugo': 147,
      'lien': 133,
      'pia': 111,
      'oren': 93,
      'hel': 111,
      'rue': 111,
      'amon': 147,
      'yuna': 133,
      'cassius': 129,
      'nell': 151,
      'ilsa': 147,
      'bram': 93,
      'hilda': 111,
      'tobin': 115,
      'greta': 111,
      'osric': 147,
      'mara': 151,
      'falk': 147,
      'vesna': 129,
      'pip': 115,
      'rosa': 115,
      'finn': 97,
      'otto': 111,
      'zara': 133,
      'leon': 151,
      'nadia': 151,
      'brix': 133,
      'kaelen': 203,
      'vesper': 207,
      'aurel': 203,
      'lunette': 207,
      'theodric': 221,
      'morwen': 221,
      'soren': 207,
      'elwin': 207,
      'fog-wraith': 167,
      'soot-hound': 171,
    };
    expect(CHESSMEN).toHaveLength(79);
    expect(new Set(CHESSMEN.map((c) => c.id)).size).toBe(79);
    const count = (t: string) => CHESSMEN.filter((c) => c.tier === t).length;
    expect([count('basic'), count('normal'), count('hero'), count('monster')]).toEqual([9, 50, 16, 4]);
    for (const c of CHESSMEN) expect(summonCost(c), c.id).toBe(expected[c.id]);
  });

  it('원작 기본형 소환수치(64·68)와 맞는다', () => {
    expect(summonCost(chessman('trainee-spear'))).toBe(64);
    expect(summonCost(chessman('trainee-scout'))).toBe(68);
  });

  it('일반 체스맨 등급은 스탯 합으로, 어빌리티 종류는 속성으로 정해진다', () => {
    const statOf = { sword: 'attack', wand: 'defense', disk: 'move', cup: 'intellect' } as const;
    for (const c of CHESSMEN.filter((x) => x.tier === 'normal')) {
      const sum = statSum(c);
      const grade = sum <= 6 ? 'C' : 'B';
      expect(c.ability, c.id).toEqual({ kind: 'general', stat: statOf[c.attribute as keyof typeof statOf], grade });
    }
  });

  it('등급 조건: 기본형 합 5, 일반 C 5~6·B 7~8, 영웅 9 이상, 영웅·마물은 전용(카드형 포함) 어빌리티', () => {
    for (const c of CHESSMEN) {
      const sum = statSum(c);
      if (c.tier === 'basic') expect(sum, c.id).toBe(5);
      if (c.tier === 'normal') expect(sum >= 5 && sum <= 8, c.id).toBe(true);
      if (c.tier === 'hero') expect(sum, c.id).toBeGreaterThanOrEqual(9);
      if (c.tier === 'hero' || c.tier === 'monster') expect(c.ability.kind, c.id).not.toBe('general');
    }
    expect(CHESSMEN.filter((c) => c.tier === 'monster').map((c) => c.id)).toEqual(['scorched-hand', 'belfry-gargoyle', 'fog-wraith', 'soot-hound']);
  });

  it('소환수치 상한은 체스맨 1장당 적용된다', () => {
    expect(withinCap(chessman('kay'), 100)).toBe(true);
    expect(withinCap(chessman('haran'), 150)).toBe(false);
    expect(withinCap(chessman('bardos'), null)).toBe(true);
  });
});

describe('속성 보정', () => {
  it('검↔성배, 지팡이↔원반', () => {
    expect(attackAttributeBonus('sword', 'sword')).toBe(2);
    expect(attackAttributeBonus('cup', 'sword')).toBe(-2);
    expect(attackAttributeBonus('sword', 'wand')).toBe(0);
    expect(intellectAttributeBonus('cup', 'cup')).toBe(2);
    expect(intellectAttributeBonus('sword', 'cup')).toBe(-2);
    expect(defenseAttributeBonus('wand', 'wand')).toBe(2);
    expect(defenseAttributeBonus('disk', 'wand')).toBe(-2);
    expect(moveAttributeBonus('disk', 'disk')).toBe(2);
    expect(moveAttributeBonus('wand', 'disk')).toBe(-2);
    expect(moveAttributeBonus('none', 'disk')).toBe(0);
  });
});

describe('팀 편성', () => {
  it('1~3명, 2인은 공격+방어, 3인은 공격+방어+지력', () => {
    expect(validateTeam(team('ragen'))).toEqual([]);
    expect(validateTeam(team('ragen', 'belk'))).toEqual([]);
    expect(validateTeam(team('ragen', 'belk', 'toan'))).toEqual([]);
    expect(validateTeam({ members: [] })).not.toEqual([]);
    const bad: Team = { members: [{ chessman: chessman('ragen'), slot: 'attack' }, { chessman: chessman('toan'), slot: 'intellect' }] };
    expect(validateTeam(bad)).not.toEqual([]);
    const dup: Team = { members: [{ chessman: chessman('ragen'), slot: 'attack' }, { chessman: chessman('ragen'), slot: 'defense' }] };
    expect(validateTeam(dup)).not.toEqual([]);
  });

  it('마력 시험 지정 눈: 솔로 공격, 2인 방어, 3인 지력, 최대 4', () => {
    expect(manaTrialFaces(team('ragen'))).toBe(3);
    expect(manaTrialFaces(team('ragen', 'belk'))).toBe(3);
    expect(manaTrialFaces(team('ragen', 'belk', 'toan'))).toBe(3);
    expect(manaTrialFaces(team('bardos'))).toBe(4);
  });
});

describe('이동', () => {
  it('이동 1은 6면체 1개, 전원 이동 2면 4면체 2개, 섞이면 6면체 1개', () => {
    expect(baseMoveDice(team('ragen'))).toEqual({ count: 1, sides: 6 });
    expect(baseMoveDice(team('haran', 'mirel'))).toEqual({ count: 2, sides: 4 });
    expect(baseMoveDice(team('haran', 'belk'))).toEqual({ count: 1, sides: 6 });
  });

  it('이동 주사위는 최대 4개', () => {
    expect(moveDiceFor(team('haran'), 2)).toEqual({ count: 4, sides: 4 });
    expect(moveDiceFor(team('haran'), 5)).toEqual({ count: 4, sides: 4 });
  });

  it('행운은 높은 눈, 불운은 낮은 눈만 나온다', () => {
    const rng = new Rng(3);
    for (let i = 0; i < 200; i++) {
      expect(rollLuckDie(rng, 6, 'high')).toBeGreaterThanOrEqual(4);
      expect(rollLuckDie(rng, 6, 'low')).toBeLessThanOrEqual(3);
      expect(rollLuckDie(rng, 4, 'high')).toBeGreaterThanOrEqual(3);
      expect(rollLuckDie(rng, 4, 'low')).toBeLessThanOrEqual(2);
    }
  });

  it('지팡이 맵의 원반 공격수는 −2, 최소 1칸', () => {
    const r = movementFromDice(team('kay'), [1, 1], 4, { mapAttribute: 'wand' });
    expect(r.attributeBonus).toBe(-2);
    expect(r.total).toBe(1);
    const up = movementFromDice(team('kay'), [2, 3], 4, { mapAttribute: 'disk', flatBonus: 4 });
    expect(up.total).toBe(11);
  });

  it('굴린 결과는 주사위 수와 범위를 지킨다', () => {
    const rng = new Rng(9);
    const r = rollMovement(rng, team('haran', 'mirel'), { extraDice: 1 });
    expect(r.dice).toHaveLength(3);
    for (const v of r.dice) expect(v).toBeGreaterThanOrEqual(1);
    for (const v of r.dice) expect(v).toBeLessThanOrEqual(4);
  });
});

describe('아이템·수문장·발판 데이터', () => {
  it('아이템 카드는 21종', () => {
    expect(ITEMS).toHaveLength(21);
    expect(new Set(ITEM_IDS).size).toBe(21);
  });

  it('시작 손패 3장, 최대 5장', () => {
    const hand = dealStartingHand(new Rng(5));
    expect(hand).toHaveLength(3);
    let h = hand;
    h = addToHand(h, 'swap').hand;
    h = addToHand(h, 'deny').hand;
    const full = addToHand(h, 'swap');
    expect(full.added).toBe(false);
    expect(full.hand).toHaveLength(MAX_HAND);
  });

  it('수문장 15종, 소집령 등급별 방어 5·3·2', () => {
    expect(KEEPERS).toHaveLength(15);
    expect(summonPool('A').map((k) => k.defense)).toEqual([5, 5]);
    expect(summonPool('B').every((k) => k.defense === 3)).toBe(true);
    expect(summonPool('C').every((k) => k.defense === 2)).toBe(true);
  });

  it('발판은 25종', () => {
    expect(TILE_KINDS).toHaveLength(25);
  });
});

describe('어빌리티', () => {
  it('일반 어빌리티 수치는 원작과 같다', () => {
    expect(generalAbilityEffect('attack', 'A')).toEqual({ extraDice: 2, flat: 0, intellect: 0, turns: 1 });
    expect(generalAbilityEffect('defense', 'B')).toEqual({ extraDice: 1, flat: 0, intellect: 0, turns: 2 });
    expect(generalAbilityEffect('attack', 'C')).toEqual({ extraDice: 0, flat: 4, intellect: 0, turns: 3 });
    expect(generalAbilityEffect('move', 'D')).toEqual({ extraDice: 0, flat: 4, intellect: 0, turns: 1 });
    expect(generalAbilityEffect('intellect', 'A')).toEqual({ extraDice: 0, flat: 0, intellect: 4, turns: 1 });
    expect(() => generalAbilityEffect('attack', 'D')).toThrow();
  });

  it('게이지는 0~100 사이에서 칸 수만큼 찬다', () => {
    expect(chargeGauge(0, chessman('trainee-spear'), 5)).toBe(50);
    expect(chargeGauge(95, chessman('ragen'), 3)).toBe(100);
    expect(chargeGauge(0, chessman('bardos'), 10)).toBe(40);
  });
});

describe('체스맨 79종 모두 실제 판에서', () => {
  it('모든 체스맨이 한 번 이상 출전한 봇 판이 규칙 오류 없이 끝남', async () => {
    const { simulate, sampleConfig } = await import('../src/rules');
    const ids = CHESSMEN.map((c) => c.id);
    for (let start = 0, seed = 1; start < ids.length; start += 12, seed++) {
      const pick = ids.slice(start, start + 12);
      while (pick.length < 12) pick.push(ids[pick.length]);
      const base = sampleConfig(seed, 4);
      const players = base.players.map((p, i) => ({
        ...p,
        units: [
          { members: [{ chessman: pick[i * 3], slot: 'attack' as const }, { chessman: pick[i * 3 + 1], slot: 'defense' as const }] },
          { members: [{ chessman: pick[i * 3 + 2], slot: 'attack' as const }] },
        ],
      }));
      const r = simulate({ ...base, players });
      expect(r.finished, `판 ${seed}`).toBe(true);
    }
  });
});

describe('카드형 어빌리티는 원작 목록 안에서만 (기획서 11-3절)', () => {
  it('노획한 창·그림자 표식·보급로 차단·연막 −50·방패벽·결사 돌격·홀수·짝수 저격·진지 교대·하급 소집령·정전 나팔', () => {
    const allowed = new Set(['mirror-spear', 'curse-seal', 'collapse', 'disrupt-50', 'deny', 'mutual-ruin', 'odd-brand', 'even-brand', 'swap', 'summon-c', 'truce-flag']);
    for (const c of CHESSMEN) if (c.ability.kind === 'card') expect(allowed.has(c.ability.item), c.id).toBe(true);
  });
});
