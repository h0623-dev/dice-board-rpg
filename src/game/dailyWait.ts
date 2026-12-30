// 못 올린 오늘의 도전 기록 보관 [제안 2026-12-30]
// 판이 끝났을 때 서버에 닿지 않아도 기록을 잃지 않게, 먼저 이 기기에 보관한 뒤 올리고 올라가면 지움.
// 그래서 올리는 중에 창을 닫아도 남아 있다가, 다음에 열거나 인터넷이 이어지면 저절로 올라감.
// 서버가 받는 날(앞뒤 하루)이 지난 것은 버리고, 날마다 가장 좋은 것 하나만 둠 (순위표도 기기마다 하나).
import { dayAccepted, type BoardView } from '../net/daily-board';
import type { Action } from '../rules';
import { UNREACHED, postDaily, serverUrl } from './net';

const KEY = 'dbr-daily-wait';
/** 뒤에서 저절로 다시 올려 보는 사이 */
const AGAIN_MS = 20_000;

export interface Waiting {
  day: string;
  name: string;
  rank: number;
  turns: number;
  actions: Action[];
}

export type SendResult = { day: string; rank: number; turns: number } & ({ kind: 'sent'; view: BoardView } | { kind: 'waiting' } | { kind: 'refused'; why: string });

/** 저장된 글 읽기: 모양이 틀렸거나 서버가 더는 받지 않는 날은 버림 */
export function parseWaiting(raw: string | null, now: number): Waiting[] {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const int = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n > 0;
  return v.filter(
    (x): x is Waiting => !!x && typeof x === 'object' && typeof x.day === 'string' && dayAccepted(x.day, now) && typeof x.name === 'string' && int(x.rank) && int(x.turns) && Array.isArray(x.actions) && x.actions.length > 0,
  );
}

/** 더함: 날마다 가장 좋은 것 하나 (같으면 먼저 것) */
export function putWaiting(list: readonly Waiting[], w: Waiting): Waiting[] {
  const old = list.find((x) => x.day === w.day);
  const keep = old && (old.rank - w.rank || old.turns - w.turns) <= 0 ? old : w;
  return [...list.filter((x) => x.day !== w.day), keep].sort((a, b) => (a.day < b.day ? -1 : 1));
}

function load(): Waiting[] {
  try {
    return parseWaiting(localStorage.getItem(KEY), Date.now());
  } catch {
    return [];
  }
}

function store(list: readonly Waiting[]): boolean {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false; // 막힌 브라우저이거나 자리가 없음
  }
}

/** 이날 아직 못 올린 내 기록 */
export function waitingOf(day: string): Waiting | null {
  return load().find((w) => w.day === day) ?? null;
}

function same(a: Waiting, b: Waiting): boolean {
  return a.day === b.day && a.rank === b.rank && a.turns === b.turns && a.actions.length === b.actions.length;
}

async function post(w: Waiting): Promise<SendResult> {
  const { day, rank, turns } = w;
  const v = await postDaily(day, w.name, w.actions);
  if (v === UNREACHED) return { day, rank, turns, kind: 'waiting' };
  return typeof v === 'string' ? { day, rank, turns, kind: 'refused', why: v } : { day, rank, turns, kind: 'sent', view: v };
}

async function flush(): Promise<SendResult[]> {
  const out: SendResult[] = [];
  if (!serverUrl()) return out;
  for (const w of load()) {
    const r = await post(w);
    out.push(r);
    if (r.kind === 'waiting') break; // 닿지 않으면 나머지도 마찬가지
    // 올리는 사이 더 좋은 기록이 들어왔으면 그것은 남김
    store(load().filter((x) => !same(x, w)));
  }
  return out;
}

/** 한 번에 하나씩만 올림 */
let chain: Promise<unknown> = Promise.resolve();

/** 보관한 것을 모두 올려 봄 */
export function sendWaiting(): Promise<SendResult[]> {
  const run = chain.then(flush, flush);
  chain = run;
  return run;
}

/** 막 끝난 도전: 보관한 뒤 올림. 보관할 수 없는 기기면 그대로 올림 */
export async function submitDaily(w: Waiting): Promise<SendResult> {
  if (!store(putWaiting(load(), w))) {
    const r = await post(w);
    return r.kind === 'waiting' ? { ...r, kind: 'refused', why: UNREACHED } : r;
  }
  const all = await sendWaiting();
  tell(all.filter((r) => r.day !== w.day));
  return all.find((r) => r.day === w.day) ?? { day: w.day, rank: w.rank, turns: w.turns, kind: 'waiting' };
}

/** 뒤늦게 올라간 것을 알리는 말 (아직 못 올렸으면 null) */
export function lateText(r: SendResult): string | null {
  const day = `${Number(r.day.slice(5, 7))}월 ${Number(r.day.slice(8, 10))}일`;
  if (r.kind === 'sent') return `못 올렸던 ${day} 도전 기록을 올렸어요${r.view.mine ? ` · ${r.view.mine.place}번째 / ${r.view.total}명` : ''}`;
  if (r.kind === 'refused') return `못 올렸던 ${day} 도전 기록을 올리지 못했어요 — ${r.why}`;
  return null;
}

// ─── 뒤에서 저절로 올리기 ──────────────────────────────

let notes: string[] = [];
const listeners = new Set<() => void>();

function tell(all: readonly SendResult[]): void {
  const lines = all.map(lateText).filter((x): x is string => !!x);
  if (!lines.length) return;
  notes.push(...lines);
  for (const fn of [...listeners]) fn();
}

/** 아직 보여 주지 않은 알림을 꺼냄 (한 번만) */
export function takeLateNotes(): string[] {
  const out = notes;
  notes = [];
  return out;
}

export function onLateNote(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let last = 0;

function again(now = false): void {
  if (!now && Date.now() - last < AGAIN_MS) return;
  if (!load().length) return;
  last = Date.now();
  void sendWaiting().then(tell);
}

/** 게임을 열 때, 인터넷이 이어질 때, 다른 앱에서 돌아올 때 */
export function startDailyRetry(): void {
  setTimeout(() => again(), 3000);
  window.addEventListener('online', () => again(true));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && again());
}
