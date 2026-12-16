import { describe, expect, it } from 'vitest';
import { plainWinChance } from '../src/rules';

describe('전투 계산', () => {
  it('같은 조건이면 반반', () => {
    for (let n = 1; n <= 6; n++) expect(plainWinChance(n, 2, n, 2)).toBeCloseTo(0.5, 6);
  });
  it('주사위 1개끼리: 동점을 빼면 정확히 1/2, 지력 +1이면 21/36을 동점 뺀 값', () => {
    expect(plainWinChance(1, 0, 1, 0)).toBeCloseTo(0.5, 6);
    // 공격 x+1 > 방어 y 인 경우 21, 동점 5 → 21/31
    expect(plainWinChance(1, 1, 1, 0)).toBeCloseTo(21 / 31, 6);
  });
  it('주사위·지력이 많을수록 높아짐', () => {
    for (let a = 1; a < 6; a++) expect(plainWinChance(a + 1, 0, 3, 0)).toBeGreaterThan(plainWinChance(a, 0, 3, 0));
    expect(plainWinChance(3, 4, 3, 0)).toBeGreaterThan(plainWinChance(3, 2, 3, 0));
    expect(plainWinChance(1, 0, 6, 0)).toBeLessThan(0.01);
  });
});
