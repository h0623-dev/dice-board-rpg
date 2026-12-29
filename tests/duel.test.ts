import { describe, expect, it } from 'vitest';
import { CHESSMEN, duelChance, plainWinChance } from '../src/rules';

describe('체스맨 맞대결 확률', () => {
  it('지력·속성 없이 주사위 수만 본 확률과 같음', () => {
    for (const a of CHESSMEN.slice(0, 6))
      for (const b of CHESSMEN.slice(0, 6)) expect(duelChance(a, b)).toBeCloseTo(plainWinChance(a.attack, 0, b.defense, 0), 10);
  });
  it('공격 주사위가 많을수록 잘 이김', () => {
    const base = { name: '', attribute: CHESSMEN[0].attribute };
    expect(duelChance({ ...base, attack: 4 }, { ...base, defense: 2 })).toBeGreaterThan(duelChance({ ...base, attack: 2 }, { ...base, defense: 2 }));
    expect(duelChance({ ...base, attack: 2 }, { ...base, defense: 2 })).toBeCloseTo(0.5, 10);
  });
});
