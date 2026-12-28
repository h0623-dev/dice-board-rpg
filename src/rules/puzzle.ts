// 「한 수 문제」 [제안 2026-12-28]: 실제 판의 한 장면에서 가장 좋은 수를 고르는 문제.
// 답은 정해 둔 것이 아니라, 고를 수 있는 수마다 그 뒤를 봇끼리 끝까지 여러 번 돌려 본 1위 확률.
import { drawItem } from './data/items';
import { applyAction } from './game/engine';
import { botAction } from './game/bot';
import { legalActions } from './game/legal';
import type { Action, GameState } from './game/state';
import type { ReplayRecord } from './replay';
import { Rng } from './rng';

export interface Puzzle {
  /** 봇끼리 둔 한 판 (이 판의 at수 앞이 문제 장면) */
  record: ReplayRecord;
  at: number;
  /** 고르는 사람의 자리 */
  seat: number;
  /** 수마다 돌려 본 판 수 */
  games: number;
  /** legalActions 순서대로 1위 확률(%) */
  rates: number[];
}

/**
 * 이 수를 두었을 때 seat가 1위를 하는(팀전이면 우리 편이 이기는) 판 수. from번째 주사위부터 games판.
 * 앞으로 나올 주사위와 상대 손패는 모르는 것으로 치고, 돌릴 때마다 새로 뽑음 (손패 장 수는 그대로).
 * 같은 번호(seed)로 재면 모든 수가 같은 주사위로 겨룸.
 */
export function winCount(s: GameState, a: Action, seat: number, games: number, seed: number, from = 0): number {
  let wins = 0;
  const side = s.players[seat].alliance;
  for (let k = from; k < from + games; k++) {
    const rng = new Rng((seed + k * 7919) >>> 0);
    const players = s.players.map((p) => (p.id === seat ? p : { ...p, hand: p.hand.map(() => drawItem(rng, s.itemPool)) }));
    let st = applyAction({ ...s, players, rng: rng.state, rigged: [] }, a).state;
    for (let guard = 0; guard < 4000 && st.pending.kind !== 'over'; guard++) st = applyAction(st, botAction(st)).state;
    const first = st.ranking?.[0];
    if (!st.forfeit && first !== undefined && st.players[first].alliance === side) wins += 1;
  }
  return wins;
}

/** 이 수를 두었을 때 1위를 하는 비율(0~1) */
export function winRate(s: GameState, a: Action, seat: number, games: number, seed: number): number {
  return winCount(s, a, seat, games, seed) / games;
}

/** 고를 수 있는 수마다의 1위 확률 */
export function rateAll(s: GameState, seat: number, games: number, seed: number): number[] {
  return legalActions(s).map((a) => winRate(s, a, seat, games, seed));
}

/** 가장 좋은 수와 이만큼(%) 안쪽이면 함께 맞은 것으로 침 (돌려 본 결과의 흔들림) */
export const PUZZLE_TIE = 2;

export function puzzleRight(rates: readonly number[], pick: number): boolean {
  return pick >= 0 && pick < rates.length && Math.max(...rates) - rates[pick] <= PUZZLE_TIE;
}

/** 문제 이름표 (답 기록에 씀) */
export const puzzleId = (p: Puzzle): string => p.record.at;

/** 문제마다 처음 고른 수의 번호. 답을 본 뒤 다시 풀어도 바뀌지 않음 */
export interface PuzzleSave {
  version: 1;
  first: Record<string, number>;
}

export function parsePuzzles(raw: string | null): PuzzleSave {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<PuzzleSave> | null;
    if (v?.version !== 1 || !v.first || typeof v.first !== 'object' || Array.isArray(v.first)) return { version: 1, first: {} };
    return { version: 1, first: Object.fromEntries(Object.entries(v.first).filter(([, n]) => Number.isInteger(n) && n >= 0)) };
  } catch {
    return { version: 1, first: {} };
  }
}

export function answerPuzzle(save: PuzzleSave, p: Puzzle, pick: number): PuzzleSave {
  return puzzleId(p) in save.first ? save : { version: 1, first: { ...save.first, [puzzleId(p)]: pick } };
}

/** 이 문제를 처음에 맞혔나 (안 풀었으면 null) */
export function puzzleResult(save: PuzzleSave, p: Puzzle): boolean | null {
  const pick = save.first[puzzleId(p)];
  return pick === undefined ? null : puzzleRight(p.rates, pick);
}

export function puzzleScore(save: PuzzleSave, list: readonly Puzzle[]): { total: number; tried: number; right: number } {
  const got = list.map((p) => puzzleResult(save, p));
  return { total: list.length, tried: got.filter((g) => g !== null).length, right: got.filter((g) => g === true).length };
}
