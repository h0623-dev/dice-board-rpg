// 내 버릇 [제안 2026-12-30]: 끝난 판에서 내가 고른 수를 여섯 버릇의 봇과 견주어 어느 쪽에 가까운지 셈. 보여 주기와 「내 그림자」 봇에만 씀
import { habitBotAction, margin, type BotHabit } from './bot-habit';
import type { ChronicleEntry } from './chronicle';
import { MAPS } from './data/maps';
import { applyAction, createGame, legalActions, unitById, type Action, type GameConfig, type GameState, type UnitConfig } from './game';
import { DEFAULT_ROOM, roomConfig } from './lobby';
import { distanceToGoal } from './map';
import type { ReplayRecord } from './replay';
import type { ItemId } from './types';

export const HABITS: readonly BotHabit[] = ['plain', 'brawler', 'careful', 'trapper', 'runner', 'spoiler'];

export const CARD_KINDS = ['move', 'trap', 'smoke', 'other', 'battle'] as const;
export type CardKind = (typeof CARD_KINDS)[number];

/** 한 판에서 본 내 버릇 (저장이 작게 숫자만) */
export interface GameStyle {
  /** 연대기 기록과 같은 시각 */
  at: string;
  /** 여섯 버릇의 뜻이 갈린 때 */
  split: number;
  /** 그중 버릇마다 나와 같은 수를 골랐을 횟수 (HABITS 순서) */
  same: number[];
  /** 싸움을 고를 수 있던 때마다 [평균으로 앞선 정도, 걸었으면 1]. 걸지 않았으면 가장 걸 만한 상대 기준 */
  fights: [number, 0 | 1][];
  /** 갈림길 [가까운 쪽을 고른 수, 모두] */
  forks: [number, number];
  /** 쓴 카드 (CARD_KINDS 순서) */
  cards: number[];
}

export type StyleLog = GameStyle[];
/** 버릇을 볼 때 쓰는 최근 판 수 */
export const STYLE_GAMES = 20;
/** 이만큼은 모여야 버릇을 말해 줌 */
export const STYLE_MIN_GAMES = 5;
/** 이보다 적으면 「아직 짐작」 */
export const STYLE_SURE_GAMES = 10;

function cardKind(id: ItemId): CardKind {
  if (id === 'trap-bomb' || id.startsWith('summon')) return 'trap';
  if (id === 'gale-boots' || id === 'feather-leap' || id === 'step-tune') return 'move';
  return id.startsWith('disrupt') ? 'smoke' : 'other';
}

/** 뜻이 같은 수면 같은 글 (함정을 어느 칸에 놓았는지까지는 따지지 않음) */
function intent(a: Action): string {
  switch (a.type) {
    case 'attack':
      return a.target ? `싸움 ${a.target.kind === 'unit' ? a.target.id : ''}` : '지나감';
    case 'branch':
      return `길 ${a.tile}`;
    case 'item': {
      const k = cardKind(a.item);
      return `카드 ${k === 'other' ? a.item : k}`;
    }
    case 'roll':
      return `굴림 ${a.unit}`;
    default:
      return a.type;
  }
}

/** 이 판에서 me가 고른 수를 견줌. skip이 참인 수(자동 진행·시간 넘김)는 내가 고른 것이 아니니 뺌 */
export function gameStyle(config: GameConfig, actions: readonly Action[], me: number, at: string, skip: (index: number) => boolean = () => false): GameStyle {
  const out: GameStyle = { at, split: 0, same: HABITS.map(() => 0), fights: [], forks: [0, 0], cards: CARD_KINDS.map(() => 0) };
  let s = createGame(config).state;
  actions.forEach((a, i) => {
    const p = s.pending;
    if (p.kind !== 'over' && p.player === me && !skip(i)) look(s, a, out);
    s = applyAction(s, a).state;
  });
  return out;
}

function look(s: GameState, a: Action, out: GameStyle): void {
  const p = s.pending;
  if (a.type === 'item') out.cards[CARD_KINDS.indexOf(cardKind(a.item))] += 1;
  if (a.type === 'card' && a.item) out.cards[CARD_KINDS.indexOf('battle')] += 1;
  if (p.kind === 'branch' && a.type === 'branch') {
    out.forks[1] += 1;
    if (distanceToGoal(s.map, a.tile) <= Math.min(...p.options.map((id) => distanceToGoal(s.map, id)))) out.forks[0] += 1;
  }
  if (p.kind === 'attack' && a.type === 'attack') {
    const u = unitById(s, p.unit);
    const foes = legalActions(s).flatMap((x) => (x.type === 'attack' && x.target?.kind === 'unit' ? [margin(s, u, unitById(s, x.target.id))] : []));
    if (foes.length) {
      const m = a.target?.kind === 'unit' ? margin(s, u, unitById(s, a.target.id)) : Math.max(...foes);
      out.fights.push([Math.round(m * 2) / 2, a.target ? 1 : 0]);
    }
  }
  if (p.kind !== 'turn' && p.kind !== 'branch' && p.kind !== 'attack') return;
  const mine = intent(a);
  const theirs = HABITS.map((h) => intent(habitBotAction(s, h)));
  if (theirs.every((x) => x === theirs[0])) return;
  out.split += 1;
  theirs.forEach((x, i) => (out.same[i] += Number(x === mine)));
}

/** 사람을 닮은 봇이 두는 법 */
export interface ShadowStyle {
  habit: BotHabit;
  /** 평균으로 이만큼은 앞서야(음수면 이만큼 밀려도) 싸움을 걺. 없으면 버릇대로 */
  nerve?: number;
}

export interface Style {
  games: number;
  /** 가장 가까운 버릇 */
  habit: BotHabit;
  /** 버릇마다 비슷한 정도 0~1, 가까운 것부터 */
  close: { habit: BotHabit; rate: number }[];
  split: number;
  /** 싸움을 고를 수 있던 때 · 건 때 · 평균으로 밀리는데도 건 때 */
  chances: number;
  fights: number;
  bold: number;
  /** 싸움을 거는 기준 (고를 때가 적으면 없음) */
  nerve: number | null;
  forks: [number, number];
  cards: Record<CardKind, number>;
}

/** 싸움을 거는 기준을 정하려면 이만큼은 골라 봐야 함 */
const NERVE_CHANCES = 4;
/** 「한 번도 안 걺」 */
export const NEVER = 99;

/** 걸었나 안 걸었나를 가장 덜 틀리게 가르는 기준. 여러 개면 0에 가까운 것 */
function nerveOf(fights: readonly [number, 0 | 1][]): number | null {
  if (fights.length < NERVE_CHANCES) return null;
  // 앞서는 싸움까지 모두 지나쳤으면 싸우지 않는 사람
  if (fights.every((f) => !f[1]) && fights.some((f) => f[0] >= 0)) return NEVER;
  let best = NEVER;
  let wrong = Infinity;
  for (const t of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6, -8, 8, -NEVER, NEVER]) {
    const miss = fights.filter(([m, took]) => Number(m >= t) !== took).length;
    if (miss < wrong) [best, wrong] = [t, miss];
  }
  return best;
}

/** 내가 고른 수가 하나라도 있는 최근 판 (끝까지 자동 진행한 판은 뺌) */
export function seenGames(log: StyleLog | undefined): GameStyle[] {
  return (log ?? []).slice(0, STYLE_GAMES).filter((g) => g.split > 0 || g.fights.length > 0 || g.forks[1] > 0);
}

/** 모인 판으로 본 내 버릇. 판이 모자라거나 버릇이 갈린 때가 너무 적으면 null */
export function styleOf(log: StyleLog | undefined): Style | null {
  const games = seenGames(log);
  if (games.length < STYLE_MIN_GAMES) return null;
  const sum = (f: (g: GameStyle) => number) => games.reduce((n, g) => n + f(g), 0);
  const split = sum((g) => g.split);
  if (split < 5) return null;
  const close = HABITS.map((habit, i) => ({ habit, rate: sum((g) => g.same[i]) / split })).sort((a, b) => b.rate - a.rate);
  const fights = games.flatMap((g) => g.fights);
  return {
    games: games.length,
    habit: close[0].habit,
    close,
    split,
    chances: fights.length,
    fights: fights.filter((f) => f[1]).length,
    bold: fights.filter((f) => f[1] && f[0] < 0).length,
    nerve: nerveOf(fights),
    forks: [sum((g) => g.forks[0]), sum((g) => g.forks[1])],
    cards: Object.fromEntries(CARD_KINDS.map((k, i) => [k, sum((g) => g.cards[i])])) as Record<CardKind, number>,
  };
}

/** 한 판을 더함: 새 판이 앞, 최근 STYLE_GAMES판만 */
export function addStyle(log: StyleLog | undefined, g: GameStyle): StyleLog {
  return [g, ...(log ?? []).filter((x) => x.at !== g.at)].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, STYLE_GAMES);
}

export function parseStyleLog(v: unknown): StyleLog | null {
  if (!Array.isArray(v)) return null;
  const count = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 10_000;
  const counts = (x: unknown, n: number): x is number[] => Array.isArray(x) && x.length === n && x.every(count);
  const out = (v as Partial<GameStyle>[]).filter(
    (g): g is GameStyle =>
      !!g &&
      typeof g.at === 'string' &&
      count(g.split) &&
      counts(g.same, HABITS.length) &&
      counts(g.forks, 2) &&
      counts(g.cards, CARD_KINDS.length) &&
      Array.isArray(g.fights) &&
      g.fights.length < 200 &&
      g.fights.every((f) => Array.isArray(f) && f.length === 2 && Number.isFinite(f[0]) && (f[1] === 0 || f[1] === 1)),
  );
  return out.length ? out.slice(0, STYLE_GAMES).map(({ at, split, same, fights, forks, cards }) => ({ at, split, same, fights, forks, cards })) : null;
}

/** 다시보기 기록에서 내 자리. 한 기기에서 여럿이 했거나 이름이 겹치면 null */
export function mySeat(entries: readonly ChronicleEntry[], r: ReplayRecord): number | null {
  const mine = entries.find((e) => e.at === r.at)?.rows.filter((x) => x.human) ?? [];
  const seats = r.players.flatMap((p, i) => (p.name === mine[0]?.name ? [i] : []));
  return mine.length === 1 && seats.length === 1 ? seats[0] : null;
}

// ─── 내 그림자 ────────────────────────────────────

export interface ShadowSeat extends ShadowStyle {
  seat: number;
}

const SHADOW_TAIL = '의 그림자';
export const shadowName = (name: string): string => `${name}${SHADOW_TAIL}`;
export const isShadowName = (name: string): boolean => name.endsWith(SHADOW_TAIL);

export const shadowOf = (s: Style): ShadowStyle => ({ habit: s.habit, ...(s.nerve === null ? {} : { nerve: s.nerve }) });

/** 내 버릇대로 두는 봇의 한 수. 싸움을 거는 기준만 나에게서 배우고 나머지는 그 버릇의 봇과 같음 */
export function shadowBotAction(s: GameState, shadow: ShadowStyle): Action {
  return habitBotAction(s, shadow.habit, shadow.nerve);
}

/** 내 그림자와 일대일: 같은 편성, 맵은 무작위, 정식전 */
export function shadowGame(me: { name: string; units: UnitConfig[] }, style: ShadowStyle, seed: number): { config: GameConfig; humans: number[]; shadow: ShadowSeat } {
  const map = MAPS[seed % MAPS.length];
  const { config, humans } = roomConfig(
    { ...DEFAULT_ROOM, mapId: map.id, randomMap: false, summonCap: null },
    [
      { kind: 'human', name: me.name, units: me.units, side: 0 },
      { kind: 'bot', name: shadowName(me.name), units: me.units, side: 1 },
    ],
    seed,
  );
  return { config, humans, shadow: { seat: 1, ...style } };
}

export function parseShadow(v: unknown): ShadowSeat | null {
  const x = v as Partial<ShadowSeat> | null | undefined;
  if (!x || !HABITS.includes(x.habit as BotHabit) || !Number.isInteger(x.seat) || x.seat! < 0) return null;
  return { seat: x.seat!, habit: x.habit!, ...(typeof x.nerve === 'number' && Number.isFinite(x.nerve) ? { nerve: x.nerve } : {}) };
}

/** 남아 있는 최근 기록에서 내 그림자와 겨룬 판 */
export function shadowRecord(entries: readonly ChronicleEntry[]): { games: number; wins: number } {
  const all = entries.filter((e) => !e.online && e.rows.length === 2 && e.rows.some((r) => r.human) && e.rows.some((r) => !r.human && isShadowName(r.name)));
  return { games: all.length, wins: all.filter((e) => e.rows.find((r) => r.human)!.rank === 1 && !e.forfeit).length };
}

/** 싸움을 거는 기준을 글로 */
export function nerveText(nerve: number | null): string {
  if (nerve === null) return '싸움은 버릇대로 골라요';
  if (nerve >= NEVER) return '웬만해서는 싸움을 걸지 않아요';
  if (nerve <= -NEVER) return '상대를 가리지 않고 싸움을 걸어요';
  if (nerve === 0) return '밀리지 않으면 싸움을 걸어요';
  return nerve < 0 ? `평균으로 ${-nerve}만큼 밀려도 싸움을 걸어요` : `평균으로 ${nerve}만큼 앞서야 싸움을 걸어요`;
}
