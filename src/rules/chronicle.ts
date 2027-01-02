import { CHESSMEN } from './data/chessmen';
// 내 연대기 · 등유 지갑 · 장 첫머리 [제안: 기획서 2-4절 엔딩·장, 15절 등유]
// 한 기기 안에 저장 (온라인 계정은 서버 단계). 저장소 접근은 화면 쪽(src/game/save.ts)이 하고 여기는 순수 계산만.
import { parseBonds, type BondLog } from './bonds';
import { JOURNEY } from './data/journey';
import { clearedStages, parseJourney, type JourneyLog } from './journey';
import { parseRuns, type RunLog } from './runs';
import { mySeat, parseStyleLog, type StyleLog } from './style';
import { addMonth, parseMonths, type Months } from './months';
import { addTeamGame, parseTeamLog, type TeamLog } from './team-log';
import { isMyMap } from './mymap';
import { isWeekMap } from './week-map';
import { DICE_SKINS, diceSkin, type DiceSkin } from './data/dice-skins';
import { dailySeed, dayKey, parseDaily, type DailyRecord } from './daily';
import { parseGuess, type GuessRecord } from './day-match';
import { gameResult } from './game/result';
import { parseCards, parseMarket, parseWish, starterCards, weekKey, type Market } from './shop';
import { applyAction } from './game/engine';
import { createGame, type GameConfig, type UnitConfig } from './game/setup';
import type { Action, GameState } from './game/state';
import type { ReplaySave } from './replay';

export interface ChronicleRow {
  name: string;
  /** 사람이 조작했나 */
  human: boolean;
  rank: number;
  side: number;
  distance: number;
  battleWins: number;
  gp: number;
}

export interface ChronicleEntry {
  /** 끝난 시각 (ISO 문자열) */
  at: string;
  mapId: string;
  mapName: string;
  turns: number;
  team: boolean;
  rows: ChronicleRow[];
  /** 이 판에서 지갑에 들어간 등유 (사람 몫 합) */
  oil: number;
  /** 사람이 낸 체스맨 (예전 기록엔 없음) */
  chessmen?: string[];
  /** 너무 빨리 끝나 등유를 받지 못함 (예전 기록은 시간, 2027-01-02부터는 차례 수로 잼) */
  short?: boolean;
  /** 내 차례를 절반 넘게 자동으로 둬서 등유를 절반만 받음 (사용자 결정 2027-01-02) */
  half?: boolean;
  /** 바퀴 제한으로 끝나 아무도 이기지 못하고 등유 몰수 [원작] */
  forfeit?: boolean;
  /** 온라인 대전 판 */
  online?: boolean;
  /** 온라인 판의 다른 사람 상대 이름 (같은 편 빼고) [제안] */
  rivals?: string[];
  /** 봇과 한 판의 봇 실력 (보통이면 없음) [제안 2026-12-17] */
  bot?: 'easy' | 'hard';
  /** 사람이 굴린 주사위 운 0~100 (판 요약 「운」과 같음, 예전 기록엔 없음) [제안 2026-12-17] */
  luck?: number;
}

/**
 * 등유 지급 조건: 모두가 이만큼씩 차례를 마친 판 (사용자 결정 2027-01-02).
 * 원작은 인원 1명당 1분 30초였지만, 차례가 빨리 도는 이 게임에서는 제대로 둔 판도 등유가 없어 차례 수로 바꿈
 */
export const MIN_TURNS_EACH = 2;

/** 모두가 MIN_TURNS_EACH 차례씩 마치기 전에 끝난 판인가 */
export function endedEarly(s: GameState): boolean {
  return s.turn.round <= MIN_TURNS_EACH;
}

/**
 * 사람의 차례 가운데 절반 넘게 자동으로 둔 판인가 (사용자 결정 2027-01-02 「자동 판은 절반만」).
 * 한 차례에 하나라도 직접 골랐으면 직접 둔 차례. auto가 참인 수는 자동 진행이나 시간 넘김으로 대신 둔 수
 */
export function mostlyAuto(config: GameConfig, actions: readonly Action[], humans: readonly number[], auto: (index: number) => boolean): boolean {
  // 차례 번호 → 그 차례에 직접 고른 것이 있나
  const turns = new Map<number, boolean>();
  let s = createGame(config).state;
  actions.forEach((a, i) => {
    const p = s.pending;
    if (p.kind !== 'over' && humans.includes(p.player) && s.order[s.turn.index] === p.player) turns.set(s.turn.number, (turns.get(s.turn.number) ?? false) || !auto(i));
    s = applyAction(s, a).state;
  });
  const left = [...turns.values()].filter((mine) => !mine).length;
  return left * 2 > turns.size;
}

/** 자동으로 둔 판의 몫 (나머지는 올림) */
export function halfOil(gp: number): number {
  return Math.ceil(gp / 2);
}

/** 등유를 절반만 받는 기록으로. 본디 받을 것이 없던 판은 그대로 */
export function withHalfOil(e: ChronicleEntry): ChronicleEntry {
  if (!e.oil) return e;
  const rows = e.rows.map((r) => (r.human ? { ...r, gp: halfOil(r.gp) } : r));
  return { ...e, rows, oil: rows.filter((r) => r.human).reduce((t, r) => t + r.gp, 0), half: true };
}

export interface ChronicleSave {
  version: 1;
  /** 등유 지갑 */
  oil: number;
  /** 최근 판부터 (최대 MAX_ENTRIES) */
  entries: ChronicleEntry[];
  /** 첫머리를 이미 본 맵 */
  seenChapters: string[];
  /** 지금까지 판 수 (기록이 잘려도 셈) */
  games: number;
  /** 사람(또는 사람의 편)이 이긴 판 수 */
  wins: number;
  /** 소환사 이름 (프롤로그 끝에 적음). 빈 글이면 아직 안 적음 */
  name: string;
  /** 프롤로그를 봤나 (처음 실행 때 한 번) */
  prologueSeen: boolean;
  /** 고른 기사단 (0 진홍 칼날단 · 1 청람 성배단 · 2 녹철 지팡이단 · 3 황금 원반단). null = 안 고름 [제안: 기획서 2-5절, 장식만] */
  order: number | null;
  /** 체스맨별 전적 (사람이 낸 체스맨, 기록이 잘려도 셈) */
  chessmen: Record<string, ChessmanStat>;
  /** 오늘의 도전 기록 (그날 것만) */
  daily: DailyRecord | null;
  /** 가진 체스맨 카드 (id → 장 수, 카드 공방) [원작 구조] */
  cards: Record<string, number>;
  /** 이번 주 카드 공방 장부 */
  market: Market | null;
  /** 대표 칭호 (칭호 id, 온라인에서 이름 옆에 보임) [제안] */
  badge?: string;
  /** 고른 주사위 (없으면 상아) · 지금까지 열린 주사위 [제안 2026-12-29] */
  die?: string;
  dice?: string[];
  /** 열린 인연 이야기 (인연 id → 0 새 이야기, 1 읽음) [제안 2026-12-29] */
  bonds?: BondLog;
  /** 원정길 구간 기록 (구간 id → 별·가장 짧은 턴·해 본 판) [제안 2026-12-29] */
  journey?: JourneyLog;
  /** 맵마다 가장 적은 차례 만에 도착한 판의 발자취 [제안 2026-12-29] */
  runs?: RunLog;
  /** 최근 판에서 본 내 버릇 [제안 2026-12-30] */
  style?: StyleLog;
  /** 온라인 상대 전적 (이름 → 만난 판·이긴 판, 기록이 잘려도 셈) [제안] */
  rivals?: Record<string, RivalStat>;
  /** 이번 주 보낸 카드 선물 수 [개선: 주 3회] */
  gifts?: { week: string; sent: number };
  /** 찜한 카드 (불씨 보관소에서 파는 체스맨 id, 최대 MAX_WISH장) [제안 2026-12-17] */
  wish?: string[];
  /** 명함의 한마디 (CARD_WORDS 번호, 없으면 0번) · 온라인 방에서 명함을 숨김 [제안 2026-12-30] */
  words?: number;
  cardHidden?: true;
  /** 달마다 셈해 둔 것 (돌아보기). 예전 기록엔 없음 → monthsOf로 읽을 것 [제안 2026-12-30] */
  months?: Months;
  /** 편성마다 성적. 예전 기록엔 없음 → teamsOf로 읽을 것 [제안 2026-12-30] */
  teams?: TeamLog;
  /** 오늘의 승부 맞힌 기록. 예전 기록엔 없음 [제안 2026-12-30] */
  guess?: GuessRecord;
}

/** 온라인 상대 전적: 내가 그 사람보다 앞 순위로 끝낸 판이 「이김」 */
export interface RivalStat {
  games: number;
  wins: number;
}

/** 상대 전적은 많이 만난 사람만 이만큼 */
export const MAX_RIVALS = 40;

export interface ChessmanStat {
  games: number;
  wins: number;
}

/** 이름 글자 수 상한 */
export const NAME_MAX = 8;

/** 이름 다듬기: 앞뒤 공백·제어 문자를 빼고 NAME_MAX자까지. 남는 게 없으면 null */
export function cleanName(raw: string): string | null {
  // eslint-disable-next-line no-control-regex
  const t = [...raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().replace(/\s+/g, ' ')].slice(0, NAME_MAX).join('').trim();
  return t ? t : null;
}

/** 이름을 정하고 프롤로그를 본 것으로 표시 */
export function withName(save: ChronicleSave, raw: string): ChronicleSave {
  return { ...save, name: cleanName(raw) ?? save.name, prologueSeen: true };
}

/** 네 등불 기사단 (기획서 2-2절, 속성 순서와 같음) */
export const ORDERS: readonly { name: string; attribute: string; color: number; motto: string }[] = [
  { name: '진홍 칼날단', attribute: 'sword', color: 0xc8373a, motto: '불꽃을 검에 입힌다' },
  { name: '청람 성배단', attribute: 'cup', color: 0x2f6fd6, motto: '불꽃을 잔에 담아 나눈다' },
  { name: '녹철 지팡이단', attribute: 'wand', color: 0x3c9a4a, motto: '불꽃으로 결계를 친다' },
  { name: '황금 원반단', attribute: 'disk', color: 0xd8a531, motto: '불꽃을 수레바퀴에 달고 달린다' },
];

/** 기사단 고르기 (같은 걸 다시 고르면 그대로). 범위 밖이면 null */
export function withOrder(save: ChronicleSave, order: number | null): ChronicleSave {
  return { ...save, order: order !== null && Number.isInteger(order) && order >= 0 && order < ORDERS.length ? order : null };
}

export const MAX_ENTRIES = 50;
/** 그 밖에 내 맵 판은 최근 몇 판만 (다른 판 기록을 밀어내지 않게 따로 셈) [제안 2026-12-30] */
export const MAX_OWN_ENTRIES = 10;

/** 내 맵 판인가: 마음대로 만든 맵이라 기록에는 남지만 등유·전적·칭호 셈에는 들어가지 않음. 이번 주의 맵은 보통 맵과 같이 셈 [제안 2026-12-30] */
export function ownGame(e: ChronicleEntry): boolean {
  return isMyMap(e.mapId) && !isWeekMap(e.mapId, e.at);
}

/** 셈에 들어가는 판만 (내 맵 판 빼고) */
export function counted(save: ChronicleSave): ChronicleEntry[] {
  return save.entries.filter((e) => !ownGame(e));
}

/** 최근 판부터 정해진 수만 남김 */
function trimEntries(entries: readonly ChronicleEntry[]): ChronicleEntry[] {
  let own = 0;
  let rest = 0;
  return entries.filter((e) => (ownGame(e) ? ++own <= MAX_OWN_ENTRIES : ++rest <= MAX_ENTRIES));
}

export function emptySave(): ChronicleSave {
  return { version: 1, oil: 0, entries: [], seenChapters: [], games: 0, wins: 0, name: '', prologueSeen: false, order: null, chessmen: {}, daily: null, cards: starterCards(), market: null };
}

const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);

/** 저장된 글을 읽음. 깨졌거나 모양이 다르면 빈 기록 */
export function parseSave(raw: string | null): ChronicleSave {
  if (!raw) return emptySave();
  try {
    const v = JSON.parse(raw) as Partial<ChronicleSave>;
    if (!v || typeof v !== 'object' || v.version !== 1) return emptySave();
    return {
      version: 1,
      oil: num(v.oil),
      entries: Array.isArray(v.entries) ? trimEntries(v.entries.filter((e) => e && typeof e.mapId === 'string' && Array.isArray(e.rows))) : [],
      seenChapters: Array.isArray(v.seenChapters) ? v.seenChapters.filter((x): x is string => typeof x === 'string') : [],
      games: num(v.games),
      wins: num(v.wins),
      name: typeof v.name === 'string' ? (cleanName(v.name) ?? '') : '',
      prologueSeen: v.prologueSeen === true,
      order: typeof v.order === 'number' && Number.isInteger(v.order) && v.order >= 0 && v.order < ORDERS.length ? v.order : null,
      chessmen: parseStats(v.chessmen),
      daily: parseDaily(v.daily),
      cards: parseCards(v.cards),
      market: parseMarket(v.market),
      ...(typeof v.badge === 'string' && BADGE_IDS.includes(v.badge) ? { badge: v.badge } : {}),
      ...parseDice(v.die, v.dice),
      ...(parseBonds(v.bonds) ? { bonds: parseBonds(v.bonds)! } : {}),
      ...(parseJourney(v.journey) ? { journey: parseJourney(v.journey)! } : {}),
      ...(parseRuns(v.runs) ? { runs: parseRuns(v.runs)! } : {}),
      ...(parseStyleLog(v.style) ? { style: parseStyleLog(v.style)! } : {}),
      ...(parseRivals(v.rivals) ? { rivals: parseRivals(v.rivals)! } : {}),
      ...(parseWish(v.wish).length ? { wish: parseWish(v.wish) } : {}),
      ...(num(v.words) > 0 && num(v.words) < 100 ? { words: num(v.words) } : {}),
      ...(v.cardHidden === true ? { cardHidden: true as const } : {}),
      ...(parseMonths(v.months) ? { months: parseMonths(v.months)! } : {}),
      ...(parseTeamLog(v.teams) ? { teams: parseTeamLog(v.teams)! } : {}),
      ...(parseGuess(v.guess) ? { guess: parseGuess(v.guess)! } : {}),
      ...(v.gifts && typeof v.gifts.week === 'string' && num(v.gifts.sent) > 0 ? { gifts: { week: v.gifts.week, sent: num(v.gifts.sent) } } : {}),
    };
  } catch {
    return emptySave();
  }
}

function parseDice(die: unknown, dice: unknown): Pick<ChronicleSave, 'die' | 'dice'> {
  const known = (id: unknown): id is string => DICE_SKINS.some((d) => d.feat !== null && d.id === id);
  const open = Array.isArray(dice) ? [...new Set(dice.filter(known))] : [];
  return { ...(open.length ? { dice: open } : {}), ...(known(die) && open.includes(die) ? { die } : {}) };
}

function parseRivals(v: unknown): Record<string, RivalStat> | null {
  if (!v || typeof v !== 'object') return null;
  const out: Record<string, RivalStat> = {};
  for (const [name, st] of Object.entries(v as Record<string, Partial<RivalStat>>)) {
    if (!st || typeof st !== 'object' || !name || name.length > 40) continue;
    const games = num(st.games);
    if (games > 0) out[name] = { games, wins: Math.min(games, num(st.wins)) };
  }
  return Object.keys(out).length ? trimRivals(out) : null;
}

function parseStats(v: unknown): Record<string, ChessmanStat> {
  const out: Record<string, ChessmanStat> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, st] of Object.entries(v as Record<string, Partial<ChessmanStat>>)) {
    if (!st || typeof st !== 'object') continue;
    const games = num(st.games);
    if (games > 0) out[id] = { games, wins: Math.min(games, num(st.wins)) };
  }
  return out;
}

/** 끝난 판 → 연대기 한 줄 */
/** rivals: 온라인 판에서 다른 기기의 사람 플레이어 번호 */
export function chronicleEntry(s: GameState, humans: readonly number[], at: string, online = false, rivals: readonly number[] = [], bot?: string): ChronicleEntry {
  const team = new Set(s.players.map((p) => p.alliance)).size < s.players.length;
  const rows: ChronicleRow[] = gameResult(s).map((r) => ({
    name: r.name,
    human: humans.includes(r.player),
    rank: r.rank,
    side: r.alliance,
    distance: r.distance,
    battleWins: r.battleWins,
    gp: r.gp,
  }));
  const chessmen = [...new Set(s.units.filter((u) => humans.includes(u.owner)).flatMap((u) => u.members.map((m) => m.chessman)))];
  const short = endedEarly(s);
  const oil = short || (isMyMap(s.map.id) && !isWeekMap(s.map.id, at)) ? 0 : rows.filter((r) => r.human).reduce((t, r) => t + r.gp, 0);
  const mySides = new Set(humans.map((i) => s.players[i]?.alliance));
  const names = rivals.filter((i) => !humans.includes(i) && s.players[i] && !mySides.has(s.players[i].alliance)).map((i) => s.players[i].name);
  return { at, mapId: s.map.id, mapName: s.map.name, turns: s.turn.number, team, rows, oil, chessmen, ...(short ? { short: true } : {}), ...(s.forfeit ? { forfeit: true } : {}), ...(online ? { online: true } : {}), ...(names.length ? { rivals: names } : {}), ...(!online && (bot === 'easy' || bot === 'hard') && humans.length < s.players.length ? { bot } : {}) };
}

/** 최근 기록의 주사위 운 평균 (운이 적힌 판만). 없으면 null [제안 2026-12-17] */
export function luckAverage(save: ChronicleSave): { avg: number; games: number } | null {
  const list = counted(save).map((e) => e.luck).filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100);
  if (!list.length) return null;
  return { avg: Math.round(list.reduce((a, b) => a + b, 0) / list.length), games: list.length };
}

/** 순위 흐름 한 판 [제안 2026-12-17]: 내(사람 줄 중 가장 앞) 순위, 꼴찌 순위, 높이 0~1 (1위 1, 꼴찌 0), 이겼나·몰수 */
export interface TrendPoint {
  rank: number;
  last: number;
  height: number;
  won: boolean;
  forfeit: boolean;
}

/** 최근 n판 순위 흐름 (오래된 판부터) [제안 2026-12-17] */
export function rankTrend(save: ChronicleSave, n = 20): TrendPoint[] {
  return counted(save)
    .slice(0, n)
    .filter((e) => e.rows.some((r) => r.human))
    .map((e) => {
      const rank = Math.min(...e.rows.filter((r) => r.human).map((r) => r.rank));
      const last = Math.max(...e.rows.map((r) => r.rank));
      const forfeit = !!e.forfeit;
      return { rank, last, height: forfeit ? 0 : last <= 1 ? 1 : (last - rank) / (last - 1), won: humanWon(e), forfeit };
    })
    .reverse();
}

/** 최근 10판과 그 전 10판의 이긴 판 수 (그 전 판이 없으면 before = null) */
export function trendWins(points: readonly TrendPoint[]): { recent: number; before: number | null } {
  const recent = points.slice(-10);
  const prev = points.slice(-20, -10);
  return { recent: recent.filter((p) => p.won).length, before: prev.length >= 5 ? prev.filter((p) => p.won).length : null };
}

/** 사람(팀전이면 사람의 편)이 이겼나 */
export function humanWon(e: ChronicleEntry): boolean {
  const first = e.rows[0];
  if (!first || e.forfeit) return false;
  return e.team ? e.rows.some((r) => r.human && r.side === first.side) : first.human;
}

/** 달 장부. 돌아보기가 생기기 전 기록이면 남아 있는 최근 판에서 셈 */
export function monthsOf(save: ChronicleSave): Months {
  return save.months ?? counted(save).filter((e) => e.rows.some((r) => r.human)).reduceRight((all, e) => addMonth(all, e, humanWon(e)), {} as Months);
}

/** 편성 성적. 이 기능이 생기기 전 기록이면 남아 있는 다시보기에서 셈 (오늘의 도전은 편성이 정해져 있어 뺌) */
export function teamsOf(save: ChronicleSave, replays: ReplaySave): TeamLog {
  if (save.teams) return save.teams;
  return [...replays.items]
    .sort((a, b) => a.at.localeCompare(b.at))
    .reduce((log, r) => {
      const seat = mySeat(save.entries, r);
      const e = save.entries.find((x) => x.at === r.at);
      // 자정을 넘겨 끝낸 도전도 가려냄
      const daily = [0, 1].some((d) => r.seed === dailySeed(dayKey(new Date(Date.parse(r.at) - d * 86_400_000))));
      return seat === null || !e || ownGame(e) || daily ? log : addTeamGame(log, r.players[seat].units, e, humanWon(e));
    }, [] as TeamLog);
}

/** 내가 짠 편성으로 끝낸 판을 편성 성적에 더함. 등유·전적처럼 내 맵 판은 세지 않음 */
export function withTeamGame(save: ChronicleSave, replays: ReplaySave, units: readonly UnitConfig[], e: ChronicleEntry): ChronicleSave {
  const teams = ownGame(e) ? teamsOf(save, replays) : addTeamGame(teamsOf(save, replays), units, e, humanWon(e));
  return teams.length ? { ...save, teams } : save;
}

/** 판을 기록에 더함 (원래 기록은 그대로 두고 새 기록을 돌려줌). 사람이 없는 구경 판은 기록하지 않음 */
export function addGame(save: ChronicleSave, e: ChronicleEntry): ChronicleSave {
  if (!e.rows.some((r) => r.human)) return save;
  const entries = trimEntries([e, ...save.entries]);
  if (ownGame(e)) return { ...save, entries };
  const months = addMonth(monthsOf(save), e, humanWon(e));
  return {
    ...save,
    oil: save.oil + e.oil,
    entries,
    games: save.games + 1,
    wins: save.wins + (humanWon(e) ? 1 : 0),
    chessmen: addStats(save.chessmen, e),
    ...(Object.keys(months).length ? { months } : {}),
    ...(e.rivals?.length || save.rivals ? { rivals: addRivals(save.rivals ?? {}, e) } : {}),
  };
}

/** 상대 전적 더하기: 내(사람 줄 중 가장 앞) 순위가 그 사람보다 앞이면 이김 */
function addRivals(stats: Record<string, RivalStat>, e: ChronicleEntry): Record<string, RivalStat> {
  const out = { ...stats };
  const me = Math.min(...e.rows.filter((r) => r.human).map((r) => r.rank));
  for (const name of e.rivals ?? []) {
    const row = e.rows.find((r) => r.name === name && !r.human);
    if (!row) continue;
    const old = out[name] ?? { games: 0, wins: 0 };
    out[name] = { games: old.games + 1, wins: old.wins + (me < row.rank ? 1 : 0) };
  }
  return trimRivals(out);
}

function trimRivals(stats: Record<string, RivalStat>): Record<string, RivalStat> {
  const keep = Object.entries(stats).sort((a, b) => b[1].games - a[1].games || a[0].localeCompare(b[0])).slice(0, MAX_RIVALS);
  return Object.fromEntries(keep);
}

/** 그 사람과의 전적 한 줄 (만난 적 없으면 null) [제안] */
export function rivalLine(save: ChronicleSave, name: string): string | null {
  const st = save.rivals?.[name];
  return st ? `나와 ${st.games}판 ${st.wins}승 ${st.games - st.wins}패` : null;
}

/** 방 자리에 붙이는 짧은 전적 (「전적 4승 3패」) */
export function rivalRecord(save: ChronicleSave, name: string): string | null {
  const st = save.rivals?.[name];
  return st ? `전적 ${st.wins}승 ${st.games - st.wins}패` : null;
}

/** 많이 만난 순 */
export function rivalRanking(save: ChronicleSave): { name: string; stat: RivalStat }[] {
  return Object.entries(save.rivals ?? {})
    .map(([name, stat]) => ({ name, stat }))
    .sort((a, b) => b.stat.games - a.stat.games || b.stat.wins - a.stat.wins || a.name.localeCompare(b.name));
}

function addStats(stats: Record<string, ChessmanStat>, e: ChronicleEntry): Record<string, ChessmanStat> {
  const out = { ...stats };
  const won = humanWon(e);
  for (const id of e.chessmen ?? []) {
    const v = out[id] ?? { games: 0, wins: 0 };
    out[id] = { games: v.games + 1, wins: v.wins + (won ? 1 : 0) };
  }
  return out;
}

/** 승률 순에 들려면 낸 판 수 [제안 2026-12-17] */
export const RATE_MIN_GAMES = 3;

/** 체스맨별 전적: 많이 낸 순 (같으면 승률 높은 순). by 'rate'면 승률 순 — 3판 이상 낸 체스맨 먼저(같으면 많이 낸 순), 그 뒤 나머지 [제안 2026-12-17] */
export function chessmanRanking(save: ChronicleSave, by: 'games' | 'rate' = 'games'): { id: string; stat: ChessmanStat }[] {
  const rate = (x: ChessmanStat) => x.wins / x.games;
  const list = Object.entries(save.chessmen)
    .map(([id, stat]) => ({ id, stat }))
    .sort((a, b) => b.stat.games - a.stat.games || rate(b.stat) - rate(a.stat) || a.id.localeCompare(b.id));
  if (by === 'games') return list;
  const enough = (x: ChessmanStat) => (x.games >= RATE_MIN_GAMES ? 0 : 1);
  return list.sort((a, b) => enough(a.stat) - enough(b.stat) || (enough(a.stat) === 0 ? rate(b.stat) - rate(a.stat) : 0) || b.stat.games - a.stat.games || a.id.localeCompare(b.id));
}

/** 내 단짝 [제안 2026-12-19, 장식만]: 이만큼 함께 낸 체스맨부터 단짝으로 보여 줌 */
export const PARTNER_MIN_GAMES = 3;
/** 함께한 판 수에 따른 단짝 단계 (장식만, 규칙 영향 없음) */
export const PARTNER_TIERS = [
  { games: 3, name: '함께 걷는 길' },
  { games: 10, name: '믿음직한 전우' },
  { games: 30, name: '평생의 단짝' },
] as const;

export interface Partner {
  id: string;
  stat: ChessmanStat;
  /** 지금 단계 이름 */
  tier: string;
  /** 다음 단계와 남은 판 수 (마지막 단계면 없음) */
  next: { name: string; left: number } | null;
}

/** 내 단짝: 많이 낸 순 1위 체스맨 (같으면 승률·이름 순, chessmanRanking과 같음). 3판 미만이면 없음 */
export function partnerOf(save: ChronicleSave): Partner | null {
  const top = chessmanRanking(save, 'games')[0];
  if (!top || top.stat.games < PARTNER_MIN_GAMES) return null;
  const tier = [...PARTNER_TIERS].reverse().find((t) => top.stat.games >= t.games)!;
  const next = PARTNER_TIERS.find((t) => top.stat.games < t.games);
  return { id: top.id, stat: top.stat, tier: tier.name, next: next ? { name: next.name, left: next.games - top.stat.games } : null };
}

/** 연대기 첫 쪽을 채울 체스맨 [제안 2026-12-31]: 가장 많이 낸 체스맨 → 아직 없으면 내 편성 맨 앞 → 그렌 */
export function chronicleFace(save: ChronicleSave, units: readonly UnitConfig[]): string {
  const top = chessmanRanking(save, 'games')[0]?.id ?? units[0]?.members[0]?.chessman;
  return typeof top === 'string' && CHESSMEN.some((c) => c.id === top) ? top : 'gren';
}

/** 연대기 한 쪽에 적히는 글 (기획서 2-4절 엔딩 「○○, ○턴 만에 첫 등불을 밝혔다」) */
export function chronicleLine(e: ChronicleEntry, sideNames: readonly string[]): string {
  const w = e.rows[0];
  if (!w) return '';
  if (e.forfeit) return `${e.turns}턴을 싸웠지만 아무도 첫 등불을 밝히지 못했다`;
  const who = e.team ? `${sideNames[w.side] ?? ''} ${w.name}` : w.name;
  return `${who}, ${e.turns}턴 만에 첫 등불을 밝혔다`;
}

/** 맵별 판 수·승리 수 */
export interface MapRecord {
  games: number;
  wins: number;
  /** 이긴 판 중 가장 적은 턴 [제안 2026-12-17] (이긴 적 없으면 없음) */
  best?: number;
}

export function mapStats(save: ChronicleSave): Map<string, MapRecord> {
  const m = new Map<string, MapRecord>();
  for (const e of save.entries) {
    const v = m.get(e.mapId) ?? { games: 0, wins: 0 };
    v.games += 1;
    if (humanWon(e)) {
      v.wins += 1;
      v.best = Math.min(v.best ?? Infinity, e.turns);
    }
    m.set(e.mapId, v);
  }
  return m;
}

/** 장 첫머리를 봤다고 표시 */
export function markChapterSeen(save: ChronicleSave, mapId: string): ChronicleSave {
  return save.seenChapters.includes(mapId) ? save : { ...save, seenChapters: [...save.seenChapters, mapId] };
}

/** 받침 있는 글자인지 (한글 음절만, 숫자·영문은 받침 없음으로 봄) */
function hasFinal(word: string): boolean {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return '013678'.includes(ch);
  return code % 28 !== 0;
}

/** 조사 붙이기: josa('로칸', '이', '가') → '로칸이' */
export function josa(word: string, withFinal: string, without: string): string {
  return word + (hasFinal(word) ? withFinal : without);
}

/** 전투 제목줄 연대기 문장 [제안: 기획서 18절 「등불 전쟁 ○년, A가 B와 맞섰다」]. ○년 = 턴 번호 */
export function battleLine(turn: number, attacker: string, defender: string, forced = false): string {
  return `${forced ? '무조건 전투 · ' : ''}등불 전쟁 ${turn}년, ${josa(attacker, '이', '가')} ${josa(defender, '과', '와')} 맞섰다`;
}

/** 명부 수집가 칭호 목표 (체스맨 종류 수) [제안 2026-12-17] */
export const COLLECTOR_GOAL = 40;

/** 카드를 한 장 이상 가진 체스맨 종류 수 */
export function ownedKinds(save: ChronicleSave): number {
  return Object.values(save.cards).filter((n) => n > 0).length;
}

/** 칭호 [제안]: 연대기 기록으로 계산 (따로 저장하지 않음, 장식만) */
export interface Achievement {
  id: string;
  name: string;
  /** 이루는 법 */
  how: string;
  /** 지금 값 / 목표 */
  now: number;
  goal: number;
}

export function achievements(save: ChronicleSave, mapIds: readonly string[]): Achievement[] {
  const games = counted(save);
  const battles = games.reduce((t, e) => t + e.rows.filter((r) => r.human).reduce((u, r) => u + r.battleWins, 0), 0);
  const wonMaps = new Set(games.filter(humanWon).map((e) => e.mapId));
  const fast = games.some((e) => humanWon(e) && e.turns <= 15);
  const list: Achievement[] = [
    { id: 'first-light', name: '첫 등불', how: '한 판 이기기', now: save.wins, goal: 1 },
    { id: 'ten-marches', name: '열 번의 행군', how: '10판 하기', now: save.games, goal: 10 },
    { id: 'veteran', name: '백전노장', how: '100판 하기', now: save.games, goal: 100 },
    { id: 'ten-lights', name: '열 개의 등불', how: '10판 이기기', now: save.wins, goal: 10 },
    { id: 'duelist', name: '결투가', how: '전투 20번 이기기 (최근 기록)', now: battles, goal: 20 },
    { id: 'swift', name: '질풍', how: '15턴 안에 이기기', now: fast ? 1 : 0, goal: 1 },
    { id: 'far-light', name: '먼 곳의 등불', how: '온라인 판에서 이기기 (최근 기록)', now: games.some((e) => e.online && humanWon(e)) ? 1 : 0, goal: 1 },
    { id: 'conqueror', name: '여섯 땅의 정복자', how: '모든 맵에서 이기기 (최근 기록)', now: mapIds.filter((m) => wonMaps.has(m)).length, goal: mapIds.length },
    { id: 'companions', name: '스무 동료', how: '체스맨 20장을 판에 내기', now: Object.keys(save.chessmen).length, goal: 20 },
    { id: 'oil-baron', name: '등유 부자', how: '지갑에 등유 1000 모으기', now: save.oil, goal: 1000 },
    { id: 'unfading', name: '꺼지지 않는 등불', how: '오늘의 도전 7일 연속 하기', now: Math.max(save.daily?.bestStreak ?? 0, save.daily?.streak ?? (save.daily ? 1 : 0)), goal: 7 },
    { id: 'giant-slayer', name: '강적 사냥꾼', how: '어려운 봇을 이기기 (최근 기록)', now: games.some((e) => e.bot === 'hard' && humanWon(e)) ? 1 : 0, goal: 1 },
    // 명부 수집가 [제안 2026-12-17]: 카드를 한 장이라도 가진 체스맨 수
    { id: 'collector', name: '명부 수집가', how: `체스맨 ${COLLECTOR_GOAL}명 모으기 (가진 카드)`, now: ownedKinds(save), goal: COLLECTOR_GOAL },
    // 원정 대장 [제안 2026-12-29]: 원정길 구간을 모두 이김
    { id: 'trail-captain', name: '원정 대장', how: '원정길 열두 구간 이기기', now: clearedStages(save.journey), goal: JOURNEY.length },
  ];
  return list.map((a) => ({ ...a, now: Math.min(a.now, a.goal) }));
}

/** 칭호 id 목록 (대표 칭호로 달 수 있는 것) */
export const BADGE_IDS: readonly string[] = ['first-light', 'ten-marches', 'veteran', 'ten-lights', 'duelist', 'swift', 'far-light', 'conqueror', 'companions', 'oil-baron', 'unfading', 'giant-slayer', 'collector', 'trail-captain'];

/** 칭호 이름. 모르는 id면 빈 글 */
export function badgeName(id: unknown): string {
  if (typeof id !== 'string' || !BADGE_IDS.includes(id)) return '';
  return achievements(emptySave(), []).find((a) => a.id === id)?.name ?? '';
}

/** 대표 칭호 달기·떼기 [제안]. 아직 이루지 않은 칭호는 달 수 없음 (null이면 뗌) */
export function withBadge(save: ChronicleSave, id: string | null, mapIds: readonly string[]): ChronicleSave {
  const { badge: _old, ...rest } = save;
  if (id === null) return rest;
  const done = achievements(save, mapIds).some((a) => a.id === id && a.now >= a.goal);
  return done ? { ...rest, badge: id } : save;
}

/** 지금 달 수 있는 대표 칭호 이름 (달았지만 기록이 잘려 조건이 사라졌으면 빈 글) */
export function currentBadge(save: ChronicleSave, mapIds: readonly string[]): string {
  if (!save.badge) return '';
  const a = achievements(save, mapIds).find((x) => x.id === save.badge);
  return a && a.now >= a.goal ? a.name : '';
}

/** 열린 주사위 id: 처음부터 쓰는 상아 + 이룬 칭호의 주사위 + 예전에 열린 것 [제안 2026-12-29] */
export function openDice(save: ChronicleSave, mapIds: readonly string[]): string[] {
  const done = new Set(achievements(save, mapIds).filter((a) => a.now >= a.goal).map((a) => a.id));
  return DICE_SKINS.filter((d) => d.feat === null || done.has(d.feat) || save.dice?.includes(d.id)).map((d) => d.id);
}

/** 열린 주사위를 기록에 남김: 최근 기록으로 세는 칭호는 나중에 풀릴 수 있어도 주사위는 계속 쓰게 */
export function keepDice(save: ChronicleSave, mapIds: readonly string[]): ChronicleSave {
  const open = openDice(save, mapIds).filter((id) => diceSkin(id).feat !== null);
  return open.length === (save.dice?.length ?? 0) ? save : { ...save, dice: open };
}

/** 주사위 고르기. 아직 열리지 않은 것은 고를 수 없음 */
export function withDie(save: ChronicleSave, id: string, mapIds: readonly string[]): ChronicleSave {
  if (!openDice(save, mapIds).includes(id)) return save;
  const { die: _old, ...rest } = keepDice(save, mapIds);
  return diceSkin(id).feat === null ? rest : { ...rest, die: id };
}

/** 이 칭호를 이루면 열리는 주사위 */
export function diceOfFeat(feat: string): DiceSkin | undefined {
  return DICE_SKINS.find((d) => d.feat === feat);
}

/** 이번 판으로 새로 이룬 칭호 (결과 화면 알림) */
export function newAchievements(before: ChronicleSave, after: ChronicleSave, mapIds: readonly string[]): Achievement[] {
  const had = new Set(achievements(before, mapIds).filter((a) => a.now >= a.goal).map((a) => a.id));
  return achievements(after, mapIds).filter((a) => a.now >= a.goal && !had.has(a.id));
}

/** 다음 칭호 [제안 2026-12-17]: 이번에 나아갔지만 아직 못 이룬 칭호 중 가장 가까운 것 (비율, 같으면 앞 순서) */
export function nearestProgress(before: ChronicleSave, after: ChronicleSave, mapIds: readonly string[]): Achievement | null {
  const was = new Map(achievements(before, mapIds).map((a) => [a.id, a.now]));
  let best: Achievement | null = null;
  for (const a of achievements(after, mapIds)) {
    if (a.now >= a.goal || a.now <= (was.get(a.id) ?? 0)) continue;
    if (!best || a.now / a.goal > best.now / best.goal) best = a;
  }
  return best;
}

/** 맵 기록 [제안 2026-12-17]: 이번 판이 그 맵 첫 승리거나 가장 적은 턴으로 이긴 판이면 알림 글 (최근 기록 기준, 몰수 판 제외) */
export function mapRecordLine(before: ChronicleSave, e: ChronicleEntry): string | null {
  if (!humanWon(e)) return null;
  const prev = mapStats(before).get(e.mapId)?.best;
  if (prev === undefined) return `${e.mapName}에서 처음 이겼어요 · ${e.turns}턴`;
  return e.turns < prev ? `★ ${e.mapName} 최단 기록! ${e.turns}턴 (이전 ${prev}턴)` : null;
}

/** 판 시작 때 그 맵의 내 기록 한 줄 [제안 2026-12-17] (최근 기록에 그 맵 판이 없으면 null) */
export function mapRecordSummary(save: ChronicleSave, mapId: string): string | null {
  const r = mapStats(save).get(mapId);
  if (!r) return null;
  return `이 맵 내 기록 · ${r.games}판 ${r.wins}승${r.best !== undefined ? ` · 최단 ${r.best}턴` : ''}`;
}

/** 체스맨이 가장 많이 이긴 맵 [제안 2026-12-17] (최근 기록, 사람이 낸 판. 같으면 판 수 적은 쪽 → 이름 순, 이긴 적 없으면 null) */
export function chessmanBestMap(save: ChronicleSave, id: string): { mapName: string; games: number; wins: number } | null {
  const by = new Map<string, { mapName: string; games: number; wins: number }>();
  for (const e of counted(save)) {
    if (!e.chessmen?.includes(id)) continue;
    const v = by.get(e.mapId) ?? { mapName: e.mapName, games: 0, wins: 0 };
    v.games += 1;
    if (humanWon(e)) v.wins += 1;
    by.set(e.mapId, v);
  }
  const best = [...by.values()].filter((v) => v.wins > 0).sort((a, b) => b.wins - a.wins || a.games - b.games || a.mapName.localeCompare(b.mapName))[0];
  return best ?? null;
}

/** 이번 주 기록 [제안 2026-12-17]: 월요일부터 (기기 현지 날짜, 최근 기록 기준) 판·승·벌어 온 등유, 지난주 판·승 */
export interface WeekStats {
  games: number;
  wins: number;
  oil: number;
  lastGames: number;
  lastWins: number;
}

export function weekStats(save: ChronicleSave, now: Date): WeekStats {
  const thisWeek = weekKey(now);
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - 7);
  const lastWeek = weekKey(mon);
  const out: WeekStats = { games: 0, wins: 0, oil: 0, lastGames: 0, lastWins: 0 };
  for (const e of counted(save)) {
    const d = new Date(e.at);
    if (Number.isNaN(d.getTime())) continue;
    const w = weekKey(d);
    if (w === thisWeek) {
      out.games += 1;
      if (humanWon(e)) out.wins += 1;
      out.oil += e.oil;
    } else if (w === lastWeek) {
      out.lastGames += 1;
      if (humanWon(e)) out.lastWins += 1;
    }
  }
  return out;
}

/** 지금 가장 가까운 칭호 [제안 2026-12-17]: 못 이룬 칭호 중 진척 비율이 가장 높은 것 (0이면 빼고, 같으면 앞 순서). 없으면 null */
export function nearestAchievement(save: ChronicleSave, mapIds: readonly string[]): Achievement | null {
  let best: Achievement | null = null;
  for (const a of achievements(save, mapIds)) {
    if (a.now >= a.goal || a.now <= 0) continue;
    if (!best || a.now / a.goal > best.now / best.goal) best = a;
  }
  return best;
}
