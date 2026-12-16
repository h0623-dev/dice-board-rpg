import { describe, expect, it } from 'vitest';
import { CHESSMEN, summonCost } from '../src/rules';
import { ATTRS, SORTS, filterCards, nextAttr } from '../src/game/cardFilter';

describe('카드 거르기·정렬', () => {
  it('속성으로 거르고, 기본은 들어온 순서, 나머지는 높은 순', () => {
    const swords = filterCards(CHESSMEN, 'sword', 0);
    expect(swords.length).toBeGreaterThan(0);
    expect(swords.every((c) => c.attribute === 'sword')).toBe(true);
    expect(swords).toEqual(CHESSMEN.filter((c) => c.attribute === 'sword'));
    const byCost = filterCards(CHESSMEN, null, SORTS.findIndex((s) => s.name === '소환수치'));
    for (let i = 1; i < byCost.length; i++) expect(summonCost(byCost[i - 1])).toBeGreaterThanOrEqual(summonCost(byCost[i]));
    expect(byCost.length).toBe(CHESSMEN.length);
  });

  it('속성 단추는 한 바퀴 돌면 「모두」로', () => {
    let a = ATTRS[0];
    for (let i = 0; i < ATTRS.length; i++) a = nextAttr(a);
    expect(a).toBeNull();
  });
});
