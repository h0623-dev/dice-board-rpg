import { describe, expect, it } from 'vitest';
import { CHESSMEN, basePrice, cardPrice, forSale, priceTag } from '../src/rules';

describe('값 표시 쌈·비쌈', () => {
  it('지금 값과 기본값 비교, 많이 사면 비싸짐', () => {
    const week = '2026-12-14';
    const sale = CHESSMEN.filter(forSale);
    const tags = sale.map((c) => priceTag(c.id, { week, bought: {} }));
    expect(tags).toContain('cheap');
    expect(tags).toContain('dear');
    for (const c of sale) {
      const m = { week, bought: {} };
      const t = priceTag(c.id, m);
      const p = cardPrice(c.id, m);
      const b = basePrice(c);
      if (t === 'cheap') expect(p).toBeLessThan(b);
      if (t === 'dear') expect(p).toBeGreaterThan(b);
    }
    const c = sale[0];
    expect(priceTag(c.id, { week, bought: { [c.id]: 4 } })).toBe('dear');
  });
});
