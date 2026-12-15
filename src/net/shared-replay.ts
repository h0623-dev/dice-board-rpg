// 판 다시보기 주소 공유 [제안] (2026-12-15). 플랫폼과 무관한 순수 코드 (서버 server/src/worker.ts와 시험이 같이 씀).
// 결과 창 「공유」가 판 기록을 서버에 맡기고 ?watch=번호 주소를 받음. 받은 사람이 열면 그 판을 다시보기로 봄.
import { MAX_REPLAY_ACTIONS, parseReplays, replayToEnd, type ReplayRecord } from '../rules';

/** 서버에 맡겨 두는 판 수 (넘으면 오래된 것부터 지움) */
export const SHARED_MAX = 500;
/** 맡겨 두는 기간 */
export const SHARED_TTL = 7 * 86_400_000;
/** 다시보기 번호 모양 */
export const WATCH_ID = /^[a-z0-9]{10}$/;

export interface SharedIndexItem {
  id: string;
  at: number;
}

/** 맡길 판 기록 확인: 모양이 맞고, 규칙대로 끝까지 돌아가 끝난 판이어야 함. 맞으면 기록, 아니면 까닭 */
export function checkSharedReplay(raw: unknown): ReplayRecord | string {
  const items = parseReplays(JSON.stringify({ version: 1, items: [raw] })).items;
  if (items.length === 0) return '판 기록 모양이 올바르지 않습니다';
  const r = items[0];
  if (r.actions.length === 0 || r.actions.length > MAX_REPLAY_ACTIONS) return '판 기록이 너무 짧거나 깁니다';
  try {
    if (replayToEnd(r).pending.kind !== 'over') return '끝나지 않은 판입니다';
  } catch {
    return '규칙에 맞지 않는 판 기록입니다';
  }
  return r;
}

/** 목록 정리: 기간이 지난 것과 개수를 넘는 오래된 것을 지울 목록으로 */
export function pruneShared(index: readonly SharedIndexItem[], now: number): { keep: SharedIndexItem[]; drop: string[] } {
  const fresh = index.filter((x) => now - x.at < SHARED_TTL).sort((a, b) => b.at - a.at);
  const keep = fresh.slice(0, SHARED_MAX);
  const kept = new Set(keep.map((x) => x.id));
  return { keep, drop: index.filter((x) => !kept.has(x.id)).map((x) => x.id) };
}

/** 저장된 목록 읽기 */
export function parseSharedIndex(v: unknown): SharedIndexItem[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is SharedIndexItem => !!x && typeof x.id === 'string' && WATCH_ID.test(x.id) && typeof x.at === 'number');
}
