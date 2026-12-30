import { MEET_HOUR } from '../net/meet';
import type { MeetView } from '../net/protocol';
import { getMeets, serverUrl } from './net';
import { notify } from './notify';

// 모임 시간 [제안 2026-12-30]: 저마다 다른 때에 들어왔다 나가지 않게, 올 수 있는 시간을 눌러 둠.
// 약속은 서버가 모으고, 내 약속만 이 기기에도 적어 그 시간에 알림 (게임을 열어 두었을 때).

const KEY = 'dbr-meets';
/** 시작하고 이만큼 안에 알림 (그보다 늦게 열었으면 알리지 않음) */
const TELL_WITHIN = 30 * 60_000;

/** 오전 9시 · 낮 12시 · 밤 12시 */
export function clockName(hour: number, minute = 0): string {
  const m = minute ? ` ${minute}분` : '';
  if (hour === 0) return `밤 12시${m}`;
  if (hour === 12) return `낮 12시${m}`;
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12}시${m}`;
}

/** 이 기기 시각으로 읽은 이름. 날짜가 바뀌면 「내일」 (밤 12시는 오늘 밤으로 읽히므로 붙이지 않음) */
export function meetName(at: number, now: number): string {
  const [d, n] = [new Date(at), new Date(now)];
  const name = clockName(d.getHours(), d.getMinutes());
  return d.getDate() !== n.getDate() && d.getHours() !== 0 ? `내일 ${name}` : name;
}

export function isNow(m: { at: number }, now: number): boolean {
  return m.at <= now && now < m.at + MEET_HOUR;
}

/** 아직 지나지 않은 모임 */
export function upcoming(meets: readonly MeetView[], now: number): MeetView[] {
  return meets.filter((m) => m.at + MEET_HOUR > now && m.count > 0);
}

/** 먼저 보여 줄 모임 하나: 지금 모이는 중 > 내가 약속한 가장 이른 것 > 사람이 가장 많은 것 */
export function mainMeet(meets: readonly MeetView[], now: number): MeetView | null {
  const list = upcoming(meets, now);
  return list.find((m) => isNow(m, now)) ?? list.find((m) => m.mine) ?? [...list].sort((a, b) => b.count - a.count || a.at - b.at)[0] ?? null;
}

/** 대기실 단추의 글: 이른 순으로 셋까지 */
export function lobbyLine(meets: readonly MeetView[], now: number): string {
  const list = upcoming(meets, now);
  if (!list.length) return '모임 시간 · 언제 올지 눌러 두기 ▸';
  const part = (m: MeetView) => `${isNow(m, now) ? '지금' : meetName(m.at, now)} ${m.count}명`;
  return `모임 시간 · ${list.slice(0, 3).map(part).join(' · ')}${list.length > 3 ? ' …' : ''} ▸`;
}

/** 처음 화면 온라인 단추의 작은 글 (모임이 없으면 null) */
export function titleLine(meets: readonly MeetView[], now: number): string | null {
  const m = mainMeet(meets, now);
  if (!m) return null;
  return isNow(m, now) ? `지금 ${m.count}명 모이는 시간` : `${meetName(m.at, now)} ${m.count}명 모임`;
}

/** 친구에게 보내는 글 */
export function meetInvite(m: MeetView, now: number): string {
  const when = isNow(m, now) ? '지금' : `${new Date(m.at).getDate() === new Date(now).getDate() ? '오늘 ' : ''}${meetName(m.at, now)}에`;
  return `${when} 「굴려라 기사단」에서 만나요!${m.count > 1 ? ` 벌써 ${m.count}명이 모여요.` : ''}`;
}

// ─── 내 약속 (이 기기) ─────────────────────────────────

export interface MyMeet {
  at: number;
  /** 그 시간에 이미 알림 */
  told?: boolean;
}

export function parseMyMeets(raw: string | null, now: number): MyMeet[] {
  try {
    const v = JSON.parse(raw ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    return v.flatMap((x: Partial<MyMeet> | null) => (x && typeof x.at === 'number' && x.at + MEET_HOUR > now ? [{ at: x.at, ...(x.told ? { told: true } : {}) }] : []));
  } catch {
    return [];
  }
}

/** 서버가 알려 준 내 약속으로 맞춤 (알린 표시는 남김) */
export function syncMine(mine: readonly MyMeet[], meets: readonly MeetView[]): MyMeet[] {
  return meets.filter((m) => m.mine).map((m) => ({ at: m.at, ...(mine.some((x) => x.at === m.at && x.told) ? { told: true } : {}) }));
}

/** 지금 알릴 약속 */
export function dueMeet(mine: readonly MyMeet[], now: number): MyMeet | null {
  return mine.find((m) => !m.told && now >= m.at && now < m.at + TELL_WITHIN) ?? null;
}

function load(): MyMeet[] {
  try {
    return parseMyMeets(localStorage.getItem(KEY), Date.now());
  } catch {
    return [];
  }
}

function store(list: readonly MyMeet[]): void {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    /* 저장 못 하면 알림만 없음 */
  }
}

/** 서버에서 모임 시간을 받을 때마다 */
export function gotMeets(meets: readonly MeetView[]): void {
  const now = Date.now();
  const mine = load();
  const next = syncMine(mine, meets);
  // 이미 시작한 시간을 고르면 알릴 것이 없음
  store(next.map((m) => (now >= m.at && !mine.some((x) => x.at === m.at) ? { ...m, told: true } : m)));
}

let cache: { at: number; meets: MeetView[] } | null = null;

/** 처음 화면용: 1분 안에 다시 물어보지 않음. 닿지 않으면 빈 목록 */
export async function fetchMeets(): Promise<MeetView[]> {
  if (!serverUrl()) return [];
  if (cache && Date.now() - cache.at < 60_000) return cache.meets;
  const v = await getMeets();
  if (typeof v === 'string' || !Array.isArray(v.meets)) return [];
  cache = { at: Date.now(), meets: v.meets };
  gotMeets(v.meets);
  return v.meets;
}

/** 대기실에서 바뀌었으면 처음 화면도 새로 받게 */
export function forgetMeets(): void {
  cache = null;
}

const listeners = new Set<(msg: string) => void>();

/** 약속한 시간이 되면 부름 (처음 화면·판에서 한 줄로 보여 줌) */
export function onMeetTime(fn: (msg: string) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const MEET_TIME_TEXT = '약속한 모임 시간이에요! 온라인 대기실에서 만나요';

function check(): void {
  const mine = load();
  const due = dueMeet(mine, Date.now());
  // 보여 줄 화면이 없으면(대기실·설정 등) 다음에 다시 봄. 다른 앱을 보고 있으면 알림으로
  if (!due || (!listeners.size && document.visibilityState === 'visible')) return;
  store(mine.map((m) => (m.at === due.at ? { ...m, told: true } : m)));
  notify.show(MEET_TIME_TEXT, 'dbr-meet');
  for (const fn of [...listeners]) fn(MEET_TIME_TEXT);
}

export function startMeetWatch(): void {
  setInterval(check, 20_000);
  setTimeout(check, 4000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
}
