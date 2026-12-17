// 오늘의 도전 [제안]: 날짜마다 맵·편성·주사위가 정해진 한 판. 같은 날이면 누구나 같은 판을 받음.
// 그날 가장 좋은 순위를 내 연대기에 적음 (이 기기에만).
import { MAPS } from './data/maps';
import type { GameConfig } from './game/setup';
import { DEFAULT_ROOM, defaultSeats, roomConfig } from './lobby';

/** 'YYYY-MM-DD' (기기의 현지 날짜) */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 날짜 글 → 시드 (FNV-1a) */
export function dailySeed(day: string): number {
  let h = 2166136261;
  for (const ch of `daily:${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % 1_000_000_000;
}

/** 오늘의 판: 나(0번, 사람) + 봇 3명, 정식전, 상한 없음. 맵·편성은 날짜로 정해짐 */
export function dailyConfig(day: string, myName = ''): { config: GameConfig; humans: number[] } {
  const seed = dailySeed(day);
  const seats = defaultSeats(seed);
  if (myName) seats[0] = { ...seats[0], name: myName };
  const room = { ...DEFAULT_ROOM, mapId: MAPS[seed % MAPS.length].id };
  return roomConfig(room, seats, seed);
}

export interface DailyRecord {
  day: string;
  /** 오늘 몇 번 했나 */
  tries: number;
  /** 오늘 가장 좋은 순위 (1이 1위) */
  bestRank: number;
  /** 그 순위일 때 가장 짧은 턴 */
  bestTurns: number;
  /** 며칠째 이어서 도전했나 [제안] (예전 기록엔 없음 → 1) */
  streak?: number;
  /** 지금까지 가장 긴 연속 도전 */
  bestStreak?: number;
  /** 날짜별 가장 좋은 순위 (도전 달력) [제안 2026-12-17]. 최근 DAYS_KEPT일만, 예전 기록엔 없음 */
  days?: Record<string, number>;
}

/** 도전 달력에 남기는 날 수 */
export const DAYS_KEPT = 42;

/** 날짜별 순위에 오늘을 더하고 오래된 날을 지움 */
function withDay(days: Record<string, number> | undefined, day: string, rank: number): Record<string, number> {
  const next = { ...(days ?? {}) };
  next[day] = Math.min(next[day] ?? rank, rank);
  const keys = Object.keys(next).sort().reverse().slice(0, DAYS_KEPT);
  return Object.fromEntries(keys.map((k) => [k, next[k]]));
}

/** 'YYYY-MM-DD'에서 n일 뒤 (n이 음수면 앞) */
export function shiftDay(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** 'YYYY-MM-DD'의 앞날 */
export function prevDay(day: string): string {
  const t = Date.parse(`${day}T00:00:00Z`) - 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** 오늘 결과를 더함. 날짜가 바뀌었으면 새로 시작 */
export function addDaily(rec: DailyRecord | null, day: string, rank: number, turns: number): DailyRecord {
  if (!rec || rec.day !== day) {
    // 어제도 했으면 이어서, 아니면 1일부터
    const streak = rec && rec.day === prevDay(day) ? (rec.streak ?? 1) + 1 : 1;
    return { day, tries: 1, bestRank: rank, bestTurns: turns, streak, bestStreak: Math.max(streak, rec?.bestStreak ?? rec?.streak ?? 1), days: withDay(rec?.days ?? (rec ? { [rec.day]: rec.bestRank } : undefined), day, rank) };
  }
  const better = rank < rec.bestRank || (rank === rec.bestRank && turns < rec.bestTurns);
  return { ...rec, day, tries: rec.tries + 1, bestRank: better ? rank : rec.bestRank, bestTurns: better ? turns : rec.bestTurns, days: withDay(rec.days ?? { [rec.day]: rec.bestRank }, day, rank) };
}

export function parseDaily(v: unknown): DailyRecord | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Partial<DailyRecord>;
  const ok = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n > 0;
  if (typeof r.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.day) || !ok(r.tries) || !ok(r.bestRank) || !ok(r.bestTurns)) return null;
  return {
    day: r.day,
    tries: r.tries!,
    bestRank: r.bestRank!,
    bestTurns: r.bestTurns!,
    ...(ok(r.streak) ? { streak: r.streak } : {}),
    ...(ok(r.bestStreak) ? { bestStreak: r.bestStreak } : {}),
    ...(parseDays(r.days) ? { days: parseDays(r.days)! } : {}),
  };
}

function parseDays(v: unknown): Record<string, number> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out: [string, number][] = [];
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 8) out.push([k, n]);
  }
  if (!out.length) return null;
  out.sort((a, b) => (a[0] < b[0] ? 1 : -1));
  return Object.fromEntries(out.slice(0, DAYS_KEPT));
}

/** 도전 달력 [제안]: 오늘이 든 주를 맨 아래로 weeks주, 월요일부터. 칸마다 날짜와 그날 가장 좋은 순위(안 했으면 null), 오늘 뒤의 날은 future */
export function dailyCalendar(rec: DailyRecord | null, today: string, weeks = 4): { day: string; rank: number | null; future: boolean }[] {
  const days = rec ? (rec.days ?? { [rec.day]: rec.bestRank }) : {};
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // 월 = 0
  const first = shiftDay(today, -dow - 7 * (weeks - 1));
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const day = shiftDay(first, i);
    return { day, rank: days[day] ?? null, future: day > today };
  });
}

/** 어제와 비교 [제안 2026-12-17]: 어제도 했으면 「어제 3위 → 오늘 최고 1위 ▲」 (안 했으면 null) */
export function dailyCompare(rec: DailyRecord | null, day: string): string | null {
  const y = rec?.days?.[prevDay(day)];
  const t = rec?.days?.[day];
  if (y === undefined || t === undefined) return null;
  const mark = t < y ? ' ▲' : t > y ? ' ▼' : ' (같음)';
  return `어제 ${y}위 → 오늘 최고 ${t}위${mark}`;
}
