// 「직접 해 보기」 [제안 2026-12-28]: 다시보기의 한 장면부터 한 자리를 골라 이어서 두는 연습 판.
// 규칙 엔진은 시드 고정 난수라, 그때와 같은 수를 두면 주사위도 그때와 같게 나옴.
import { applyAction } from './game/engine';
import { gameResult } from './game/result';
import { createGame } from './game/setup';
import type { GameState } from './game/state';
import { replayConfig, replayToEnd, type ReplayRecord } from './replay';

/** 기록의 앞 at수까지 둔 상태 (0이면 처음). 마지막 수 앞까지만 */
export function replayStateAt(r: ReplayRecord, at: number): GameState {
  let state = createGame(replayConfig(r)).state;
  for (const a of r.actions.slice(0, practiceAt(r, at))) state = applyAction(state, a).state;
  return state;
}

/** 이어서 둘 수 있는 자리로 맞춤: 0 ~ 마지막 수 앞 */
export function practiceAt(r: ReplayRecord, at: number): number {
  return Math.max(0, Math.min(r.actions.length - 1, Math.floor(at) || 0));
}

/** 전투 도중(카드 고르기) 장면이면 그 전투가 시작되기 앞의 수, 아니면 at 그대로. 그 사이는 기록대로 보여 줌 */
export function practiceLead(r: ReplayRecord, at: number): number {
  const end = practiceAt(r, at);
  let state = createGame(replayConfig(r)).state;
  let lead = 0;
  for (let i = 0; i <= end; i++) {
    if (state.pending.kind !== 'battle-card') lead = i;
    if (i < end) state = applyAction(state, r.actions[i]).state;
  }
  return lead;
}

/** 그 판의 순위 (자리 번호 → 순위). 기록이 끝까지 안 갔거나 깨졌으면 빈 목록 */
export function replayRanks(r: ReplayRecord): Map<number, number> {
  try {
    const end = replayToEnd(r);
    return new Map(end.pending.kind === 'over' ? gameResult(end).map((x) => [x.player, x.rank]) : []);
  } catch {
    return new Map();
  }
}

/** 처음 고를 자리: 내 이름과 같은 자리, 없으면 첫 자리 */
export function practiceSeat(r: ReplayRecord, name: string): number {
  return Math.max(0, r.players.findIndex((p) => p.name === name));
}

/** 연습이 끝났을 때 한 줄: 그때 순위와 견줌 */
export function practiceLine(was: number | undefined, now: number): string {
  if (was === undefined) return `이번에는 ${now}위`;
  if (now === was) return `그때와 같은 ${now}위예요`;
  return now < was ? `그때 ${was}위 → 이번 ${now}위 ▲ ${was - now}계단 올랐어요` : `그때 ${was}위 → 이번 ${now}위 ▼ ${now - was}계단 내려갔어요`;
}
