import { HABITS, styleOf } from './style';
import { BADGE_IDS, ORDERS, achievements, chessmanRanking, type ChronicleSave } from './chronicle';
import type { BotHabit } from './bot-habit';
import { CHESSMEN } from './data/chessmen';
import { DICE_SKINS, diceSkin } from './data/dice-skins';

/**
 * 소환사 명함 [제안 2026-12-30, 장식만]: 내 전적·기사단·단짝·버릇·주사위·한마디를 카드 한 장으로.
 * 온라인 방에는 짧은 글 하나(nameCardCode)로 보냄. 기기에서 스스로 적어 보내는 값이라 승부나 보상에는 쓰지 않음.
 */
export interface NameCard {
  games: number;
  wins: number;
  /** 이룬 칭호 수 */
  feats: number;
  /** 기사단 (ORDERS 순서). 고르지 않았으면 null */
  order: number | null;
  die: string;
  /** 가장 많이 낸 체스맨과 함께한 판 수. 아직 낸 적이 없으면 null */
  mate: { id: string; games: number } | null;
  /** 내 버릇. 판이 모자라면 null */
  habit: BotHabit | null;
  /** 한마디 (CARD_WORDS 순서) */
  words: number;
}

/** 한마디. 정해진 글에서만 고름 (욕설 걱정 없음). 번호로 저장하므로 순서를 바꾸지 말고 맨 뒤에만 더할 것 */
export const CARD_WORDS: readonly string[] = [
  '잘 부탁드려요',
  '한 판 더 하실래요?',
  '첫 등불은 내 차지',
  '천천히 두는 편이에요',
  '싸움은 피하지 않아요',
  '싸움보다 달리기예요',
  '주사위는 내 편이에요',
  '감옥은 이제 그만',
  '보물상자는 못 지나쳐요',
  '지더라도 즐겁게',
  '오늘은 느낌이 좋아요',
  '길 좀 비켜 주세요',
];

export const FEAT_TOTAL = BADGE_IDS.length;
const HEAD = '1';
const MOST = 99_999;

export function nameCardOf(save: ChronicleSave, mapIds: readonly string[]): NameCard {
  const top = chessmanRanking(save, 'games')[0];
  const games = Math.min(save.games, MOST);
  return {
    games,
    wins: Math.min(save.wins, games),
    feats: achievements(save, mapIds).filter((a) => a.now >= a.goal).length,
    order: save.order,
    die: diceSkin(save.die).id,
    mate: top ? { id: top.id, games: Math.min(top.stat.games, MOST) } : null,
    habit: styleOf(save.style)?.habit ?? null,
    // 새 버전에서 고른 모르는 번호면 처음 것
    words: CARD_WORDS[save.words ?? 0] ? (save.words ?? 0) : 0,
  };
}

/** 온라인으로 보내는 짧은 글 */
export function nameCardCode(c: NameCard): string {
  return [HEAD, c.games, c.wins, c.feats, c.order ?? '-', c.die, c.mate?.id ?? '-', c.mate?.games ?? 0, c.habit ?? '-', c.words].join('.');
}

/** 짧은 글 → 명함. 남이 보낸 글이므로 모양이나 값이 조금이라도 다르면 null */
export function readNameCard(code: unknown): NameCard | null {
  if (typeof code !== 'string' || code.length > 120) return null;
  const v = code.split('.');
  if (v.length !== 10 || v[0] !== HEAD) return null;
  const n = (i: number, max: number): number => (/^\d{1,5}$/.test(v[i]) && Number(v[i]) <= max ? Number(v[i]) : NaN);
  const c: NameCard = {
    games: n(1, MOST),
    wins: n(2, MOST),
    feats: n(3, FEAT_TOTAL),
    order: v[4] === '-' ? null : n(4, ORDERS.length - 1),
    die: v[5],
    mate: v[6] === '-' ? null : { id: v[6], games: n(7, MOST) },
    habit: v[8] === '-' ? null : (v[8] as BotHabit),
    words: n(9, CARD_WORDS.length - 1),
  };
  const ok =
    ![c.games, c.wins, c.feats, c.order ?? 0, c.mate?.games ?? 0, c.words].some(Number.isNaN) &&
    c.wins <= c.games &&
    DICE_SKINS.some((d) => d.id === c.die) &&
    (!c.mate || CHESSMEN.some((x) => x.id === c.mate!.id)) &&
    (!c.habit || HABITS.includes(c.habit));
  // 같은 명함은 글도 하나 (앞에 0을 붙인 수 따위는 받지 않음)
  return ok && nameCardCode(c) === code ? c : null;
}

/** 승률 (%). 판이 없으면 null */
export function cardRate(c: NameCard): number | null {
  return c.games ? Math.round((c.wins / c.games) * 100) : null;
}

/** 한마디 바꾸기 · 온라인에서 보여 주기 켜고 끄기 */
export function withWords(save: ChronicleSave, words: number): ChronicleSave {
  const { words: _old, ...rest } = save;
  return words > 0 && words < CARD_WORDS.length ? { ...rest, words } : rest;
}

export function withCardHidden(save: ChronicleSave, hidden: boolean): ChronicleSave {
  const { cardHidden: _old, ...rest } = save;
  return hidden ? { ...rest, cardHidden: true } : rest;
}
