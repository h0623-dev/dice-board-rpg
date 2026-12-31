import { describe, expect, it, vi } from 'vitest';

// 화면 코드가 Phaser를 부르므로 시험에서는 빈 것으로 바꿈
vi.mock('phaser', () => {
  class Any {}
  const GameObjects = new Proxy({}, { get: () => Any });
  return { default: { BlendModes: {} }, Scene: class {}, GameObjects, Input: {}, Math: {}, BlendModes: {}, Geom: {} };
});

import { CHESSMEN, MAX_COPIES, basePrice, cardPrice, emptySave, forSale, marketFor } from '../src/rules';
import { detailSpots } from '../src/game/cardDetail';
import { visibleRows } from '../src/game/cardGrid';
import { sift, type CardView } from '../src/game/cardList';
import { weekPick } from '../src/game/ShopScene';

const ALL: CardView = { tier: null, attr: null, only: 0, sort: 0 };

describe('도감·불씨 보관소 목록', () => {
  it('보이는 줄과 위아래 한 줄만 만듦', () => {
    // 줄 높이 100, 보이는 높이 500, 줄 27개
    expect(visibleRows(0, 500, 0, 100, 27)).toEqual([0, 6]);
    expect(visibleRows(1000, 500, 0, 100, 27)).toEqual([9, 16]);
    expect(visibleRows(2200, 500, 0, 100, 27)).toEqual([21, 26]);
    // 맨 위에 걸개가 있으면 그만큼 늦게
    expect(visibleRows(0, 500, 300, 100, 27)).toEqual([0, 3]);
  });

  it('등급·가진 카드·찜으로 거름. 찾는 동안에는 등급을 보지 않음', () => {
    const cards = { gren: 1, vivian: 2 };
    expect(sift(CHESSMEN, ALL, '', cards, []).length).toBe(CHESSMEN.length);
    expect(sift(CHESSMEN, { ...ALL, tier: 'hero' }, '', cards, []).every((f) => f.c.tier === 'hero')).toBe(true);
    expect(sift(CHESSMEN, { ...ALL, only: 1 }, '', cards, []).map((f) => f.c.id).sort()).toEqual(['gren', 'vivian']);
    expect(sift(CHESSMEN, { ...ALL, only: 2 }, '', cards, ['ophel']).map((f) => f.c.id)).toEqual(['ophel']);
    expect(sift(CHESSMEN, { ...ALL, tier: 'hero' }, '비비안', cards, []).map((f) => f.c.id)).toEqual(['vivian']);
  });
});

describe('카드 상세 장면 자리', () => {
  it('어느 폰 비율에서도 위에서부터 겹치지 않고, 작은 무대가 들어감', () => {
    for (let H = 1280; H <= 1600; H += 20) {
      const s = detailSpots(H);
      expect(s.stats).toBeGreaterThanOrEqual(s.art);
      expect(s.ability).toBeGreaterThanOrEqual(s.stats + 94);
      expect(s.stage).toBeGreaterThanOrEqual(s.ability + 82);
      expect(s.stageH).toBeGreaterThanOrEqual(220);
      expect(s.stage + s.stageH).toBeLessThanOrEqual(s.record - 14);
      expect(s.record + 12).toBeLessThanOrEqual(s.row);
      expect(s.row + 60).toBeLessThanOrEqual(s.main - 14);
      expect(s.main + 84).toBeLessThanOrEqual(H - 16);
    }
  });
});

describe('이번 주의 체스맨', () => {
  it('파는 카드 가운데 값이 내린 것만, 다 모은 카드는 빼고, 같은 주에는 늘 같은 카드', () => {
    for (let w = 1; w <= 52; w++) {
      const week = `2027-W${String(w).padStart(2, '0')}`;
      const save = emptySave();
      const p = weekPick(save, week);
      expect(weekPick(save, week)?.c.id).toBe(p?.c.id);
      if (!p) continue;
      expect(forSale(p.c)).toBe(true);
      expect(p.price).toBe(cardPrice(p.c.id, marketFor(save, week)));
      expect(p.price).toBeLessThan(basePrice(p.c));
      const full = { ...save, cards: { [p.c.id]: MAX_COPIES } };
      expect(weekPick(full, week)?.c.id).not.toBe(p.c.id);
    }
  });
});
