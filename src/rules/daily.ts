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
    return { day, tries: 1, bestRank: rank, bestTurns: turns, streak, bestStreak: Math.max(streak, rec?.bestStreak ?? rec?.streak ?? 1) };
  }
  const better = rank < rec.bestRank || (rank === rec.bestRank && turns < rec.bestTurns);
  return { ...rec, day, tries: rec.tries + 1, bestRank: better ? rank : rec.bestRank, bestTurns: better ? turns : rec.bestTurns };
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
  };
}
