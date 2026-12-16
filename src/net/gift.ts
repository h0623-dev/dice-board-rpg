// 카드 선물 [개선: 기획서 15절 「친구에게 카드 선물 주 3회」] (2026-12-16).
// 보내는 사람이 카드 1장을 맡기면 서버가 8자 코드를 줌. 받는 사람이 코드를 넣으면 한 번만 받음 (7일 동안).
// 카드·등유는 아직 각 기기가 들고 있으므로 서버는 맡김·건넴만 함 (속임 막기는 서버 저장 단계).
import { CHESSMEN } from '../rules';
import { cleanChat } from './protocol';

export const GIFT_TTL = 7 * 24 * 3_600_000;
export const GIFT_MAX = 2000;
/** 보내는 사람 이름 글자 수 */
const FROM_MAX = 12;

export interface Gift {
  card: string;
  from: string;
  at: number;
}

/** 보낸 글 검사: 아는 카드와 이름만 (이름은 욕설 가림) */
export function checkGift(raw: unknown, now: number): Gift | string {
  const v = raw as { card?: unknown; from?: unknown } | null;
  if (!v || typeof v !== 'object') return '선물 모양이 틀렸습니다';
  if (typeof v.card !== 'string' || !CHESSMEN.some((c) => c.id === v.card)) return '알 수 없는 카드입니다';
  const from = typeof v.from === 'string' ? cleanChat(v.from, FROM_MAX) : '';
  return { card: v.card, from: from || '이름 없는 소환사', at: now };
}

/** 저장된 선물 읽기 (기간이 지났으면 null) */
export function parseGift(v: unknown, now: number): Gift | null {
  const g = v as Partial<Gift> | null;
  if (!g || typeof g.card !== 'string' || typeof g.from !== 'string' || typeof g.at !== 'number') return null;
  if (now - g.at >= GIFT_TTL) return null;
  return { card: g.card, from: g.from, at: g.at };
}
