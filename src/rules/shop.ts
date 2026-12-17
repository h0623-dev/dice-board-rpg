// 카드 공방 [원작: 매직카덴 — GP로 체스맨 카드를 삼, 같은 카드 최대 3장, 되팔기 25%]
// 값 공식·처음 가진 카드·시세는 원작 자료가 없어 새로 정함 [제안]. 한 기기용 (계정·서버는 M4 이후).
import type { ChronicleSave } from './chronicle';
import { summonCost } from './cost';
import { CHESSMEN, chessman } from './data/chessmen';
import type { ChessmanDef, Tier } from './types';

/** 같은 카드 최대 보유 [원작] */
export const MAX_COPIES = 3;
/** 되팔기 = 지금 값의 25% [원작] */
export const RESALE_RATE = 0.25;
/** 등급별 값 배율 (소환수치 × 배율, 10 단위) [제안]. 기본형은 원작 50GP에 맞춤 */
export const TIER_PRICE: Record<Tier, number | null> = { basic: 0.8, normal: 1, hero: 2, monster: null };
/** 시세 한도 [기획서 15절 개선: 상한 2배, 하한 0.7배] */
export const PRICE_MIN = 0.7;
export const PRICE_MAX = 2;
/** 이번 주에 한 장 살 때마다 그 카드 값 +15% [제안] */
export const DEMAND_STEP = 0.15;

/** 카드 공방에서 파는 카드 (마물은 얻는 방법이 정해지지 않아 팔지 않음) */
export function forSale(c: ChessmanDef): boolean {
  return TIER_PRICE[c.tier] !== null;
}

/** 기본값 = 소환수치 × 등급 배율, 10 단위 반올림 */
export function basePrice(c: ChessmanDef): number {
  const k = TIER_PRICE[c.tier] ?? 0;
  return Math.max(10, Math.round((summonCost(c) * k) / 10) * 10);
}

/** 그 주의 월요일 'YYYY-MM-DD' (기기 현지 날짜). 시세는 매주 월요일에 바뀜 */
export function weekKey(d: Date): string {
  const day = (d.getDay() + 6) % 7;
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${m.getFullYear()}-${p(m.getMonth() + 1)}-${p(m.getDate())}`;
}

/** 이번 주 시세: 주·카드마다 정해지는 0.85~1.15배 [제안: 서버가 없어 주간 판매량 대신] */
export function marketFactor(week: string, id: string): number {
  let h = 2166136261;
  for (const ch of `${week}:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return 0.85 + ((h % 1000) / 999) * 0.3;
}

export interface Market {
  week: string;
  /** 이번 주에 산 장 수 (카드별) */
  bought: Record<string, number>;
}

/** 이번 주 장부 (주가 바뀌었으면 비움) */
export function marketFor(save: ChronicleSave, week: string): Market {
  return save.market && save.market.week === week ? save.market : { week, bought: {} };
}

/** 지금 값: 기본값 × 시세 × (1 + 이번 주에 산 수 × 15%), 0.7~2배 안, 10 단위 */
export function cardPrice(id: string, market: Market): number {
  const c = chessman(id);
  const k = Math.min(PRICE_MAX, Math.max(PRICE_MIN, marketFactor(market.week, id) * (1 + DEMAND_STEP * (market.bought[id] ?? 0))));
  return Math.max(10, Math.round((basePrice(c) * k) / 10) * 10);
}

export function resalePrice(id: string, market: Market): number {
  return Math.floor(cardPrice(id, market) * RESALE_RATE);
}

/** 처음 가진 카드 [제안]: 기본형 9종 모두 + 속성마다 가장 싼 일반 1장 (4장) */
export function starterCards(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of CHESSMEN) if (c.tier === 'basic') out[c.id] = 1;
  for (const attr of ['sword', 'cup', 'wand', 'disk'] as const) {
    const cheapest = CHESSMEN.filter((c) => c.tier === 'normal' && c.attribute === attr).sort((a, b) => summonCost(a) - summonCost(b) || a.id.localeCompare(b.id))[0];
    if (cheapest) out[cheapest.id] = 1;
  }
  return out;
}

/** 가진 카드 id (1장 이상) */
export function ownedIds(save: ChronicleSave): Set<string> {
  return new Set(Object.entries(save.cards).filter(([, n]) => n > 0).map(([id]) => id));
}

export type ShopResult = { ok: true; save: ChronicleSave; price: number } | { ok: false; reason: string };

export function buyCard(save: ChronicleSave, id: string, week: string): ShopResult {
  const c = CHESSMEN.find((x) => x.id === id);
  if (!c || !forSale(c)) return { ok: false, reason: '불씨 보관소에서 팔지 않는 카드입니다' };
  const have = save.cards[id] ?? 0;
  if (have >= MAX_COPIES) return { ok: false, reason: `같은 카드는 ${MAX_COPIES}장까지 가질 수 있습니다` };
  const market = marketFor(save, week);
  const price = cardPrice(id, market);
  if (save.oil < price) return { ok: false, reason: `등유가 ${price - save.oil} 모자랍니다` };
  return {
    ok: true,
    price,
    save: {
      ...save,
      oil: save.oil - price,
      cards: { ...save.cards, [id]: have + 1 },
      market: { week, bought: { ...market.bought, [id]: (market.bought[id] ?? 0) + 1 } },
    },
  };
}

/** 되팔기: 마지막 1장은 편성에 쓰고 있을 수 있어 막지 않음 (편성 검사에서 걸림) */
export function sellCard(save: ChronicleSave, id: string, week: string): ShopResult {
  const have = save.cards[id] ?? 0;
  if (have <= 0) return { ok: false, reason: '가지고 있지 않은 카드입니다' };
  const market = marketFor(save, week);
  const price = resalePrice(id, market);
  const cards = { ...save.cards, [id]: have - 1 };
  if (cards[id] === 0) delete cards[id];
  return { ok: true, price, save: { ...save, oil: save.oil + price, cards, market } };
}

/** 저장 글에서 읽은 보유 카드 (없으면 처음 카드) */
export function parseCards(v: unknown): Record<string, number> {
  if (!v || typeof v !== 'object') return starterCards();
  const known = new Set(CHESSMEN.map((c) => c.id));
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(v as Record<string, unknown>)) {
    if (known.has(id) && typeof n === 'number' && Number.isInteger(n) && n > 0) out[id] = Math.min(MAX_COPIES, n);
  }
  return out;
}

export function parseMarket(v: unknown): Market | null {
  const m = v as Partial<Market> | null;
  if (!m || typeof m.week !== 'string' || !m.bought || typeof m.bought !== 'object') return null;
  const bought: Record<string, number> = {};
  for (const [id, n] of Object.entries(m.bought)) if (typeof n === 'number' && Number.isInteger(n) && n > 0) bought[id] = n;
  return { week: m.week, bought };
}

/** 편성에 가지지 않은 카드가 있으면 그 이름들 */
export function unownedInFormation(units: readonly { members: readonly { chessman: string }[] }[], owned: ReadonlySet<string>): string[] {
  return [...new Set(units.flatMap((u) => u.members.map((m) => m.chessman)))].filter((id) => !owned.has(id)).map((id) => chessman(id).name);
}

// ─── 카드 선물 [개선: 기획서 15절 「친구에게 카드 선물 주 3회」] ───

/** 한 주에 보낼 수 있는 선물 수 */
export const GIFT_WEEKLY = 3;

/** 이번 주에 더 보낼 수 있는 선물 수 */
export function giftsLeft(save: ChronicleSave, week: string): number {
  const sent = save.gifts?.week === week ? save.gifts.sent : 0;
  return Math.max(0, GIFT_WEEKLY - sent);
}

/** 보내기 전에 검사 (못 보내면 까닭) */
export function giftProblem(save: ChronicleSave, id: string, week: string): string | null {
  if ((save.cards[id] ?? 0) <= 0) return '가지고 있지 않은 카드입니다';
  if (giftsLeft(save, week) <= 0) return `선물은 한 주에 ${GIFT_WEEKLY}번까지 보낼 수 있습니다`;
  return null;
}

/** 선물 보냄: 카드 1장을 빼고 이번 주 선물 수를 늘림 */
export function sendGiftCard(save: ChronicleSave, id: string, week: string): ChronicleSave {
  const cards = { ...save.cards, [id]: (save.cards[id] ?? 0) - 1 };
  if (cards[id] <= 0) delete cards[id];
  const sent = (save.gifts?.week === week ? save.gifts.sent : 0) + 1;
  return { ...save, cards, gifts: { week, sent } };
}

/** 받기 전에 검사 (못 받으면 까닭) */
export function receiveProblem(save: ChronicleSave, id: string): string | null {
  if (!CHESSMEN.some((c) => c.id === id)) return '알 수 없는 카드입니다';
  if ((save.cards[id] ?? 0) >= MAX_COPIES) return `같은 카드는 ${MAX_COPIES}장까지라 받을 수 없어요 (하나를 팔고 받아 주세요)`;
  return null;
}

export function receiveGiftCard(save: ChronicleSave, id: string): ChronicleSave {
  return { ...save, cards: { ...save.cards, [id]: Math.min(MAX_COPIES, (save.cards[id] ?? 0) + 1) } };
}

/** 찜한 카드 최대 수 [제안] */
export const MAX_WISH = 8;

/** 저장된 찜 목록 읽기: 파는 체스맨만, 겹치지 않게, 최대 MAX_WISH장 */
export function parseWish(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const id of v) {
    if (typeof id !== 'string' || out.includes(id)) continue;
    const c = CHESSMEN.find((x) => x.id === id);
    if (c && forSale(c)) out.push(id);
    if (out.length >= MAX_WISH) break;
  }
  return out;
}

/** 찜 넣기·빼기. 꽉 찼거나 팔지 않는 카드면 그대로 (ok: false) */
export function toggleWish(save: ChronicleSave, id: string): { save: ChronicleSave; ok: boolean; on: boolean } {
  const list = save.wish ?? [];
  if (list.includes(id)) {
    const rest = list.filter((x) => x !== id);
    const { wish: _drop, ...base } = save;
    void _drop;
    return { save: rest.length ? { ...save, wish: rest } : base, ok: true, on: false };
  }
  const c = CHESSMEN.find((x) => x.id === id);
  if (!c || !forSale(c) || list.length >= MAX_WISH) return { save, ok: false, on: false };
  return { save: { ...save, wish: [...list, id] }, ok: true, on: true };
}

/** 찜한 카드를 모두 (한 장씩, 아직 3장이 아닌 것만) 사려면 드는 등유 */
export function wishCost(save: ChronicleSave, market: Market): { cards: number; oil: number } {
  const ids = (save.wish ?? []).filter((id) => (save.cards[id] ?? 0) < MAX_COPIES);
  return { cards: ids.length, oil: ids.reduce((t, id) => t + cardPrice(id, market), 0) };
}

/** 등유가 늘어 이제 처음으로 살 수 있게 된 찜한 카드 (3장 다 가진 카드 빼고) */
export function newlyAffordable(before: ChronicleSave, after: ChronicleSave, market: Market): string[] {
  return (after.wish ?? []).filter((id) => {
    if ((after.cards[id] ?? 0) >= MAX_COPIES) return false;
    const price = cardPrice(id, market);
    return price <= after.oil && price > before.oil;
  });
}

/** 값 표시 [제안 2026-12-17]: 지금 값이 기본값보다 5% 넘게 싸면 'cheap', 비싸면 'dear' (시세·이번 주 산 수 모두 반영) */
export function priceTag(id: string, market: Market): 'cheap' | 'dear' | null {
  const base = basePrice(chessman(id));
  const now = cardPrice(id, market);
  return now < base * 0.95 ? 'cheap' : now > base * 1.05 ? 'dear' : null;
}
