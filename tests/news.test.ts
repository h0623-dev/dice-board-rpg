import { describe, expect, it } from 'vitest';
import { NEWS } from '../src/game/news';

describe('업데이트 소식', () => {
  it('새 것이 맨 앞, 번호가 겹치지 않고 내용이 있음', () => {
    const ids = NEWS.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort().reverse()).toEqual(ids);
    for (const n of NEWS) {
      expect(n.id).toMatch(/^\d{4}-\d{2}-\d{2}(-\d+)?$/);
      expect(n.title.length).toBeGreaterThan(0);
      expect(n.items.length).toBeGreaterThan(0);
    }
  });
});
