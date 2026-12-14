import { describe, expect, it } from 'vitest';
import {
  CHESSMEN,
  DEFAULT_ROOM,
  MAX_COPIES,
  PRICE_MAX,
  PRICE_MIN,
  Rng,
  autoFormation,
  basePrice,
  buyCard,
  cardPrice,
  chessman,
  defaultSeats,
  emptySave,
  formationProblems,
  marketFor,
  ownedIds,
  parseCards,
  parseMarket,
  parseSave,
  resalePrice,
  roomProblems,
  sellCard,
  starterCards,
  summonCost,
  unownedInFormation,
  weekKey,
} from '../src/rules';

const WEEK = '2026-12-14';
const rich = () => ({ ...emptySave(), oil: 100_000 });
const expensiveNormal = CHESSMEN.filter((c) => c.tier === 'normal' && !(c.id in starterCards())).sort((a, b) => summonCost(b) - summonCost(a))[0];

describe('카드 공방', () => {
  it('처음 가진 카드: 기본형 9종 + 속성마다 일반 1장, 마물·영웅 없음', () => {
    const s = starterCards();
    const ids = Object.keys(s).map((id) => chessman(id));
    expect(ids.filter((c) => c.tier === 'basic')).toHaveLength(CHESSMEN.filter((c) => c.tier === 'basic').length);
    expect(ids.filter((c) => c.tier === 'normal')).toHaveLength(4);
    expect(new Set(ids.filter((c) => c.tier === 'normal').map((c) => c.attribute)).size).toBe(4);
    expect(ids.some((c) => c.tier === 'hero' || c.tier === 'monster')).toBe(false);
    expect(Object.values(s).every((n) => n === 1)).toBe(true);
  });

  it('처음 카드만으로 4장 편성을 짤 수 있음', () => {
    const f = autoFormation(new Rng(3), DEFAULT_ROOM.summonCap, ownedIds(emptySave()));
    expect(formationProblems(f, DEFAULT_ROOM.summonCap)).toEqual([]);
    expect(unownedInFormation(f, ownedIds(emptySave()))).toEqual([]);
  });

  it('값은 기본값의 0.7~2배 안, 10 단위, 마물은 팔지 않음', () => {
    for (const c of CHESSMEN) {
      if (c.tier === 'monster') {
        expect(buyCard(rich(), c.id, WEEK)).toEqual({ ok: false, reason: '불씨 보관소에서 팔지 않는 카드입니다' });
        continue;
      }
      const p = cardPrice(c.id, { week: WEEK, bought: {} });
      expect(p % 10).toBe(0);
      expect(p).toBeGreaterThanOrEqual(Math.floor(basePrice(c) * PRICE_MIN) - 10);
      expect(p).toBeLessThanOrEqual(Math.ceil(basePrice(c) * PRICE_MAX) + 10);
    }
  });

  it('사면 등유가 줄고 장 수가 늘며, 이번 주 값이 오름', () => {
    const id = expensiveNormal.id;
    const r = buyCard(rich(), id, WEEK);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.oil).toBe(100_000 - r.price);
    expect(r.save.cards[id]).toBe(1);
    expect(cardPrice(id, marketFor(r.save, WEEK))).toBeGreaterThan(r.price);
    // 다음 주에는 장부가 비어 값이 처음으로
    const next = marketFor(r.save, '2026-12-21');
    expect(next.bought).toEqual({});
  });

  it('같은 카드는 3장까지', () => {
    let s = rich();
    for (let i = 0; i < MAX_COPIES; i++) {
      const r = buyCard(s, expensiveNormal.id, WEEK);
      expect(r.ok).toBe(true);
      if (r.ok) s = r.save;
    }
    const r = buyCard(s, expensiveNormal.id, WEEK);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('3장');
  });

  it('등유가 모자라면 못 삼', () => {
    const r = buyCard({ ...emptySave(), oil: 0 }, expensiveNormal.id, WEEK);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/등유가 \d+ 모자랍니다/);
  });

  it('되팔기는 지금 값의 25%, 마지막 장을 팔면 목록에서 빠짐', () => {
    const id = Object.keys(starterCards())[0];
    const s = emptySave();
    const market = marketFor(s, WEEK);
    expect(resalePrice(id, market)).toBe(Math.floor(cardPrice(id, market) * 0.25));
    const r = sellCard(s, id, WEEK);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.oil).toBe(resalePrice(id, market));
    expect(id in r.save.cards).toBe(false);
    expect(sellCard(r.save, id, WEEK).ok).toBe(false);
  });

  it('저장 글 읽기: 없으면 처음 카드, 이상한 값은 버리고 3장으로 자름', () => {
    expect(parseCards(undefined)).toEqual(starterCards());
    const basic = CHESSMEN.find((c) => c.tier === 'basic')!.id;
    expect(parseCards({ [basic]: 9, nope: 1, [CHESSMEN[1].id]: -1, [CHESSMEN[2].id]: 1.5 })).toEqual({ [basic]: 3 });
    expect(parseMarket({ week: WEEK, bought: { a: 2, b: 'x' } })).toEqual({ week: WEEK, bought: { a: 2 } });
    expect(parseMarket(null)).toBeNull();
    // 예전 저장(카드 칸 없음)은 처음 카드를 받음
    const old = parseSave(JSON.stringify({ version: 1, oil: 50, entries: [] }));
    expect(old.cards).toEqual(starterCards());
    expect(old.market).toBeNull();
  });

  it('주 열쇠는 그 주 월요일', () => {
    expect(weekKey(new Date(2026, 11, 14))).toBe('2026-12-14'); // 월
    expect(weekKey(new Date(2026, 11, 20))).toBe('2026-12-14'); // 일
    expect(weekKey(new Date(2026, 11, 21))).toBe('2026-12-21');
  });
});

describe('보유 카드 제한', () => {
  it('사람 자리만 가지지 않은 카드를 문제로 봄', () => {
    const seats = defaultSeats(5);
    const owned = new Set<string>();
    const problems = roomProblems(DEFAULT_ROOM, seats, owned);
    const human = seats.find((s) => s.kind === 'human')!.name;
    const bots = seats.filter((s) => s.kind === 'bot').map((s) => s.name);
    expect(problems.some((p) => p.startsWith(`${human}: 가지지 않은 카드`))).toBe(true);
    expect(problems.some((p) => bots.some((b) => p.startsWith(`${b}: 가지지 않은 카드`)))).toBe(false);
    // 보유 정보를 안 주면 검사하지 않음 (빠른 시작·오늘의 도전)
    expect(roomProblems(DEFAULT_ROOM, seats).some((p) => p.includes('가지지 않은'))).toBe(false);
  });

  it('자동 편성은 허용한 카드만 씀', () => {
    const allowed = new Set(Object.keys(starterCards()));
    for (let i = 0; i < 20; i++) {
      const f = autoFormation(new Rng(i), null, allowed);
      expect(f.flatMap((u) => u.members.map((m) => m.chessman)).every((id) => allowed.has(id))).toBe(true);
    }
  });
});
