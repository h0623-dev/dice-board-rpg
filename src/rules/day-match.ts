// 오늘의 승부 [제안 2026-12-30]: 날마다 모두에게 같은 봇끼리의 판 하나. 누가 이길지 고르고 구경함.
// 거는 것도 받는 것도 없이 맞힌 기록만 남김.
import { dailyConfig, dailySeed, shiftDay } from './daily';
import { MAPS } from './data/maps';
import { botAction } from './game/bot';
import { applyAction } from './game/engine';
import { createGame, type GameConfig } from './game/setup';
import type { Action } from './game/state';
import { DEFAULT_ROOM, defaultSeats, roomConfig } from './lobby';

/** 겨루는 기사단 수 */
export const DAY_TEAMS = 3;
/** 너무 빨리 끝나거나 늘어지는 판은 다시 뽑음 (턴) */
export const DAY_TURNS = [12, 45] as const;
/** 맞힌 기록을 남기는 날 수 */
export const GUESS_KEPT = 42;

export interface DayMatch {
  config: GameConfig;
  actions: Action[];
  winner: number;
  turns: number;
}

/** 그날의 판. 같은 날이면 누구나 같음 (오늘의 도전과는 다른 맵) */
export function dayMatch(day: string): DayMatch {
  const base = dailySeed(`match:${day}`);
  const avoid = dailyConfig(day).config.map.id;
  const maps = MAPS.filter((m) => m.id !== avoid);
  let last: DayMatch | null = null;
  for (let k = 0; k < 12; k++) {
    const seed = (base + k * 7919) % 1_000_000_000;
    const seats = defaultSeats(seed).map((s, i) => ({ ...s, kind: i < DAY_TEAMS ? ('bot' as const) : ('empty' as const) }));
    const { config } = roomConfig({ ...DEFAULT_ROOM, mapId: maps[base % maps.length].id }, seats, seed);
    let s = createGame(config).state;
    const actions: Action[] = [];
    while (s.pending.kind !== 'over') {
      const a = botAction(s);
      actions.push(a);
      s = applyAction(s, a).state;
    }
    const winner = s.ranking?.[0];
    if (s.forfeit || winner === undefined) continue;
    last = { config, actions, winner, turns: s.turn.number };
    if (last.turns >= DAY_TURNS[0] && last.turns <= DAY_TURNS[1]) return last;
  }
  if (!last) throw new Error(`판을 만들지 못함: ${day}`);
  return last;
}

export interface GuessRecord {
  /** 골랐지만 아직 끝까지 보지 않은 판 */
  open: { day: string; pick: number; won: number } | null;
  /** 날짜별 [고른 자리, 이긴 자리]. 최근 GUESS_KEPT일만 */
  days: Record<string, [number, number]>;
  tries: number;
  hits: number;
  /** 지금 이어서 맞힌 수 (쉰 날은 끊지 않음) */
  run: number;
  best: number;
}

export const NO_GUESS: GuessRecord = { open: null, days: {}, tries: 0, hits: 0, run: 0, best: 0 };

/** 고른 판의 끝을 봄. won을 주면 실제로 본 결과로 적음 */
export function settleGuess(rec: GuessRecord, won?: number): GuessRecord {
  if (!rec.open) return rec;
  const { day, pick } = rec.open;
  const w = won ?? rec.open.won;
  const hit = pick === w;
  const run = hit ? rec.run + 1 : 0;
  const days = Object.fromEntries(
    Object.entries({ ...rec.days, [day]: [pick, w] as [number, number] })
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .slice(0, GUESS_KEPT),
  );
  return { open: null, days, tries: rec.tries + 1, hits: rec.hits + (hit ? 1 : 0), run, best: Math.max(rec.best, run) };
}

/** 오늘 누가 이길지 고름. 하루에 한 번이고 바꿀 수 없음. 끝까지 보지 않은 지난 판이 있으면 그것부터 적음 */
export function guessDay(rec: GuessRecord | undefined, day: string, pick: number, won: number): GuessRecord {
  const now = rec ?? NO_GUESS;
  if (now.open?.day === day || now.days[day]) return now;
  return { ...settleGuess(now), open: { day, pick, won } };
}

/** 그날 어떻게 됐나: 'open' = 고르고 아직 안 봄 */
export function guessOn(rec: GuessRecord | undefined, day: string): { pick: number; won: number; open: boolean } | null {
  if (rec?.open?.day === day) return { ...rec.open, open: true };
  const d = rec?.days[day];
  return d ? { pick: d[0], won: d[1], open: false } : null;
}

/** 최근 n일 (오래된 날부터): 맞힘 true, 틀림 false, 안 함 null */
export function guessTrail(rec: GuessRecord | undefined, today: string, n: number): (boolean | null)[] {
  return Array.from({ length: n }, (_, i) => {
    const d = rec?.days[shiftDay(today, i - n + 1)];
    return d ? d[0] === d[1] : null;
  });
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const seat = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 8;
const count = (n: unknown): number => (typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : 0);

export function parseGuess(v: unknown): GuessRecord | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Partial<GuessRecord>;
  const days: GuessRecord['days'] = {};
  if (r.days && typeof r.days === 'object')
    for (const [k, d] of Object.entries(r.days).slice(0, GUESS_KEPT)) if (DAY.test(k) && Array.isArray(d) && seat(d[0]) && seat(d[1])) days[k] = [d[0], d[1]];
  const o = r.open;
  const open = o && typeof o === 'object' && typeof o.day === 'string' && DAY.test(o.day) && seat(o.pick) && seat(o.won) ? { day: o.day, pick: o.pick, won: o.won } : null;
  const tries = count(r.tries);
  if (!open && !tries) return null;
  const hits = Math.min(tries, count(r.hits));
  const run = Math.min(hits, count(r.run));
  return { open, days, tries, hits, run, best: Math.min(hits, Math.max(run, count(r.best))) };
}
