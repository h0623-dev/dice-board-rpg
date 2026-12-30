// 모임 시간 [제안 2026-12-30]: 올 수 있는 시간을 눌러 두면 모두에게 몇 명인지 보임 (서버·화면 공용, 순수 계산).
// 시각은 모두 1970년부터 센 밀리초라 나라가 달라도 같은 때를 가리킴. 화면이 그 기기 시각으로 보여 줌.
import { cleanText, NAME_MAX } from './protocol';
import type { MeetView } from './protocol';

export const MEET_HOUR = 3_600_000;
/** 지금부터 몇 칸(시간) 뒤까지 고르나 */
export const MEET_SLOTS = 24;
/** 한 사람이 고를 수 있는 시간 수 */
export const MEET_MAX = 3;
/** 서버가 가지고 있는 약속 수 상한 */
export const MEET_TOTAL = 1000;
/** 이름은 이만큼만 보냄 */
const NAMES_MAX = 12;

export interface Pledge {
  /** 시작 시각 (정각) */
  at: number;
  client: string;
  name: string;
}

/** 고를 수 있는 시간들: 지금이 든 시간부터 */
export function meetSlots(now: number): number[] {
  const first = Math.floor(now / MEET_HOUR) * MEET_HOUR;
  return Array.from({ length: MEET_SLOTS }, (_, i) => first + i * MEET_HOUR);
}

/** 지난 약속은 지움 */
export function pruneMeets(list: readonly Pledge[], now: number): Pledge[] {
  return list.filter((p) => p.at + MEET_HOUR > now);
}

/** 가장 먼저 지워야 할 때 (약속이 없으면 null) */
export function nextExpiry(list: readonly Pledge[]): number | null {
  return list.length ? Math.min(...list.map((p) => p.at)) + MEET_HOUR : null;
}

/** 약속하기·거두기. 안 되면 까닭 */
export function setPledge(list: readonly Pledge[], who: { client: string; name: string }, at: unknown, on: boolean, now: number): Pledge[] | string {
  if (typeof at !== 'number' || !meetSlots(now).includes(at)) return '고를 수 없는 시간이에요';
  const rest = pruneMeets(list, now).filter((p) => !(p.client === who.client && p.at === at));
  if (!on) return rest;
  if (rest.filter((p) => p.client === who.client).length >= MEET_MAX) return `모임 시간은 ${MEET_MAX}개까지 고를 수 있어요`;
  if (rest.length >= MEET_TOTAL) return '지금은 약속이 너무 많아요. 나중에 다시 해 주세요';
  return [...rest, { at, client: who.client, name: who.name }];
}

/** 이 사람에게 보여 줄 모임 시간 (사람이 있는 시간만, 이른 순) */
export function meetView(list: readonly Pledge[], client: string, now: number): MeetView[] {
  const by = new Map<number, Pledge[]>();
  for (const p of pruneMeets(list, now)) by.set(p.at, [...(by.get(p.at) ?? []), p]);
  return [...by.entries()]
    .sort(([a], [b]) => a - b)
    .map(([at, ps]) => ({ at, count: ps.length, names: ps.slice(0, NAMES_MAX).map((p) => p.name), ...(ps.some((p) => p.client === client) ? { mine: true } : {}) }));
}

/** 저장된 약속 읽기 (모양이 틀리면 뺌) */
export function parseMeets(raw: unknown, now: number): Pledge[] {
  if (!Array.isArray(raw)) return [];
  const ok = raw.flatMap((v: unknown) => {
    const p = v as Partial<Pledge> | null;
    return p && typeof p.at === 'number' && p.at % MEET_HOUR === 0 && typeof p.client === 'string' && typeof p.name === 'string' ? [{ at: p.at, client: p.client, name: cleanText(p.name, NAME_MAX) || '손님' }] : [];
  });
  return pruneMeets(ok, now).slice(0, MEET_TOTAL);
}
