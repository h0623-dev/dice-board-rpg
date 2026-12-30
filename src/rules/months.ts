// 돌아보기 [제안 2026-12-30]: 달마다 둔 판을 짧게 셈해 둠. 최근 판 기록은 50판까지만 남으므로 따로 쌓음.
// 장식만 — 등유·칭호·규칙에는 쓰지 않음. 화면은 src/game/lookBackPanel.ts
import type { ChronicleEntry } from './chronicle';
import { MAPS } from './data/maps';
import { CHESSMEN } from './data/chessmen';
import { isMyMap } from './mymap';

/** [판, 이긴 판] */
export type Tally = [number, number];

export interface MonthLog {
  games: number;
  wins: number;
  /** 지나온 턴 */
  turns: number;
  /** 이긴 전투 */
  fights: number;
  oil: number;
  online: number;
  /** 판을 둔 날 (1일이 맨 아래 자리인 이진수) */
  days: number;
  /** 주사위 운: [합, 잰 판] */
  luck: Tally;
  /** 지금 이어지는 연승 · 이달 가장 긴 연승 (지난달에서 이어진 것도 셈) */
  run: number;
  best: number;
  chess: Record<string, Tally>;
  maps: Record<string, Tally>;
  /** 온라인에서 만난 상대 → 만난 판 */
  met: Record<string, number>;
  /** 가장 적은 턴으로 이긴 판 */
  fast?: { turns: number; map: string };
}

export type Months = Record<string, MonthLog>;

/** 남겨 두는 달 수 (지난해 열두 달을 올해 내내 볼 수 있게 두 해) */
export const MAX_MONTHS = 24;
/** 한 달에 적어 두는 체스맨·상대 수 */
const MAX_NAMES = 40;
/** 이번 주의 맵은 주마다 달라 한 이름으로 묶음 */
export const WEEK_KEY = 'week';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const monthKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

const top = <T>(all: Record<string, T>, size: (v: T) => number): [string, T][] => Object.entries(all).sort((a, b) => size(b[1]) - size(a[1]) || a[0].localeCompare(b[0]));
const trim = <T>(all: Record<string, T>, size: (v: T) => number): Record<string, T> => (Object.keys(all).length > MAX_NAMES ? Object.fromEntries(top(all, size).slice(0, MAX_NAMES)) : all);
const plus = (all: Record<string, Tally>, key: string, won: boolean): Record<string, Tally> => ({ ...all, [key]: [(all[key]?.[0] ?? 0) + 1, (all[key]?.[1] ?? 0) + (won ? 1 : 0)] });

/** 끝난 판 하나를 그달에 더함 (사람이 둔, 셈에 들어가는 판만 넘길 것) */
export function addMonth(months: Months, e: ChronicleEntry, won: boolean): Months {
  const d = new Date(e.at);
  if (Number.isNaN(d.getTime())) return months;
  const key = monthKey(d);
  const before = Object.keys(months).filter((k) => k < key).sort().pop();
  const m: MonthLog = months[key] ?? { games: 0, wins: 0, turns: 0, fights: 0, oil: 0, online: 0, days: 0, luck: [0, 0], run: before ? months[before].run : 0, best: 0, chess: {}, maps: {}, met: {} };
  const map = isMyMap(e.mapId) ? WEEK_KEY : e.mapId;
  const run = won ? m.run + 1 : 0;
  const next: MonthLog = {
    games: m.games + 1,
    wins: m.wins + (won ? 1 : 0),
    turns: m.turns + e.turns,
    fights: m.fights + e.rows.reduce((n, r) => n + (r.human ? r.battleWins : 0), 0),
    oil: m.oil + e.oil,
    online: m.online + (e.online ? 1 : 0),
    days: (m.days | (1 << (d.getDate() - 1))) >>> 0,
    luck: typeof e.luck === 'number' ? [m.luck[0] + Math.round(e.luck), m.luck[1] + 1] : m.luck,
    run,
    best: Math.max(m.best, run),
    chess: trim((e.chessmen ?? []).reduce((all, id) => plus(all, id, won), m.chess), (v) => v[0]),
    maps: plus(m.maps, map, won),
    met: trim((e.rivals ?? []).reduce((all, n) => ({ ...all, [n]: (all[n] ?? 0) + 1 }), m.met), (v) => v),
    ...(won && (!m.fast || e.turns < m.fast.turns) ? { fast: { turns: e.turns, map } } : m.fast ? { fast: m.fast } : {}),
  };
  const all = { ...months, [key]: next };
  return Object.fromEntries(Object.keys(all).sort().slice(-MAX_MONTHS).map((k) => [k, all[k]]));
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const tally = (v: unknown): Tally => (Array.isArray(v) ? [num(v[0]), num(v[1])] : [0, 0]);
function names<T>(v: unknown, read: (x: unknown) => T, size: (x: T) => number): Record<string, T> {
  if (!v || typeof v !== 'object') return {};
  const list = Object.entries(v).filter(([k]) => k && k.length <= 40).map(([k, x]) => [k, read(x)] as const);
  return trim(Object.fromEntries(list.filter(([, x]) => size(x) > 0)), size);
}

/** 저장된 달 장부 읽기. 없으면(예전 기록) null → 최근 판에서 새로 셈 */
export function parseMonths(v: unknown): Months | null {
  if (!v || typeof v !== 'object') return null;
  const out: Months = {};
  for (const key of Object.keys(v).filter((k) => MONTH_RE.test(k)).sort().slice(-MAX_MONTHS)) {
    const m = (v as Record<string, Partial<MonthLog> | null>)[key];
    const games = num(m?.games);
    if (!m || !games) continue;
    const fast = m.fast && typeof m.fast.map === 'string' && num(m.fast.turns) ? { turns: num(m.fast.turns), map: m.fast.map } : null;
    out[key] = {
      games,
      wins: Math.min(games, num(m.wins)),
      turns: num(m.turns),
      fights: num(m.fights),
      oil: num(m.oil),
      online: Math.min(games, num(m.online)),
      days: num(m.days) % 2 ** 31,
      luck: tally(m.luck),
      run: num(m.run),
      best: num(m.best),
      chess: names(m.chess, tally, (x) => x[0]),
      maps: names(m.maps, tally, (x) => x[0]),
      met: names(m.met, num, (x) => x),
      ...(fast ? { fast } : {}),
    };
  }
  return Object.keys(out).length ? out : null;
}

/** 한 달('2026-12') 또는 한 해('2026')를 돌아본 것 */
export interface LookBack {
  period: string;
  year: boolean;
  /** 「2026년 12월」 */
  label: string;
  games: number;
  wins: number;
  /** 이긴 비율 (%) */
  rate: number;
  turns: number;
  fights: number;
  oil: number;
  online: number;
  /** 판을 둔 날 수 */
  days: number;
  /** 주사위 운 평균 (잰 판이 없으면 null) */
  luck: number | null;
  best: number;
  fast: { turns: number; map: string } | null;
  /** 많이 함께한 순 */
  chess: { id: string; games: number; wins: number }[];
  maps: { id: string; name: string; games: number; wins: number }[];
  met: { name: string; games: number }[];
  /** 해: 달마다 둔 판(12칸), 달: 날마다 뒀나(그달 날 수만큼) */
  chart: number[];
  /** 바로 앞 달·해에 둔 판 (기록이 없으면 null) */
  before: number | null;
}

export const mapKeyName = (key: string): string => (key === WEEK_KEY ? '이번 주의 맵' : (MAPS.find((m) => m.id === key)?.name ?? '사라진 맵'));
export const periodLabel = (p: string): string => (p.length === 4 ? `${p}년` : `${p.slice(0, 4)}년 ${Number(p.slice(5))}월`);

/** 돌아볼 수 있는 달(오래된 것부터)과 해 */
export function periodsOf(months: Months): { months: string[]; years: string[] } {
  const list = Object.keys(months).sort();
  return { months: list, years: [...new Set(list.map((k) => k.slice(0, 4)))] };
}

function previous(p: string): string {
  if (p.length === 4) return String(Number(p) - 1);
  const [y, m] = p.split('-').map(Number);
  return monthKey(new Date(y, m - 2, 1));
}

export function lookBack(months: Months, period: string): LookBack | null {
  const inside = (p: string) => Object.keys(months).filter((k) => k === p || k.startsWith(`${p}-`)).sort().map((k) => ({ k, m: months[k] }));
  const list = inside(period);
  if (!list.length) return null;
  const year = period.length === 4;
  const sum = (f: (m: MonthLog) => number) => list.reduce((n, { m }) => n + f(m), 0);
  const join = <T>(pick: (m: MonthLog) => Record<string, T>, add: (a: T | undefined, b: T) => T) => {
    const out: Record<string, T> = {};
    for (const { m } of list) for (const [k, v] of Object.entries(pick(m))) out[k] = add(out[k], v);
    return out;
  };
  const two = (a: Tally | undefined, b: Tally): Tally => [(a?.[0] ?? 0) + b[0], (a?.[1] ?? 0) + b[1]];
  const bits = (n: number) => Array.from({ length: 31 }, (_, i) => (n >>> i) & 1);
  const known = new Set(CHESSMEN.map((c) => c.id));
  const games = sum((m) => m.games);
  const wins = sum((m) => m.wins);
  const measured = sum((m) => m.luck[1]);
  const fast = list.flatMap(({ m }) => m.fast ?? []).sort((a, b) => a.turns - b.turns)[0] ?? null;
  const prior = inside(previous(period));
  const [y, mon] = period.split('-').map(Number);
  return {
    period,
    year,
    label: periodLabel(period),
    games,
    wins,
    rate: Math.round((wins / games) * 100),
    turns: sum((m) => m.turns),
    fights: sum((m) => m.fights),
    oil: sum((m) => m.oil),
    online: sum((m) => m.online),
    days: sum((m) => bits(m.days).reduce((a, b) => a + b, 0)),
    luck: measured ? Math.round(sum((m) => m.luck[0]) / measured) : null,
    best: Math.max(...list.map(({ m }) => m.best)),
    fast,
    chess: top(join((m) => m.chess, two), (v) => v[0]).filter(([id]) => known.has(id)).map(([id, [g, w]]) => ({ id, games: g, wins: w })),
    maps: top(join((m) => m.maps, two), (v) => v[0]).map(([id, [g, w]]) => ({ id, name: mapKeyName(id), games: g, wins: w })),
    met: top(join((m) => m.met, (a: number | undefined, b) => (a ?? 0) + b), (v) => v).map(([name, g]) => ({ name, games: g })),
    chart: year ? Array.from({ length: 12 }, (_, i) => months[`${period}-${String(i + 1).padStart(2, '0')}`]?.games ?? 0) : bits(list[0].m.days).slice(0, new Date(y, mon, 0).getDate()),
    before: prior.length ? prior.reduce((n, { m }) => n + m.games, 0) : null,
  };
}

/** 그 달·해에 어울리는 별명과 까닭 (앞에서부터 처음 맞는 것) */
export function lookBackName(l: LookBack): { name: string; why: string } {
  const mate = l.chess[0];
  const per = l.fights / l.games;
  if (l.games < 5) return { name: '이제 막 길을 나선 이', why: `${l.games}판을 걸어왔어요` };
  if (l.best >= 5) return { name: '꺾이지 않는 불꽃', why: `${l.best}판을 내리 이겼어요` };
  if (l.rate >= 60) return { name: '첫 등불의 주인', why: `이긴 판이 ${l.rate}%예요` };
  if (l.online * 2 >= l.games) return { name: '먼 곳의 벗', why: `온라인에서 ${l.online}판을 함께했어요` };
  if (l.days >= (l.year ? 60 : 15)) return { name: '날마다 등불을 든 이', why: `${l.days}일이나 판을 뒀어요` };
  if (per >= 2) return { name: '칼을 아끼지 않는 이', why: `한 판에 전투를 ${per.toFixed(1)}번씩 이겼어요` };
  if (l.luck !== null && l.luck <= 42 && l.rate >= 35) return { name: '운을 이긴 이', why: `주사위 운은 ${l.luck}이었지만 ${l.wins}판을 이겼어요` };
  if (l.luck !== null && l.luck >= 58) return { name: '별이 돕는 이', why: `주사위 운이 평균 ${l.luck}이었어요` };
  if (mate && mate.games >= l.games * 0.7) return { name: '한 사람을 믿는 이', why: `${l.games}판 가운데 ${mate.games}판을 단짝과 걸었어요` };
  if (l.chess.length >= 12) return { name: '모두의 대장', why: `체스맨 ${l.chess.length}명과 함께했어요` };
  return { name: '꾸준한 여행자', why: `${l.turns}턴을 걸어왔어요` };
}
