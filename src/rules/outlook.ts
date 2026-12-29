// 「판세 보기」 [제안 2026-12-29]: 판의 여러 장면(고르게 뽑은 차례와 지금)에서 끝까지 여러 번 돌려 보고, 사람마다 1위를 할 확률을 셈함.
// 재는 방법은 「한 수 문제」·「되짚기」와 같음: 그 뒤는 모두 보통 봇처럼 두고, 볼 수 없는 손패와 앞으로 나올 주사위는 돌릴 때마다 새로 뽑음.
import { drawItem } from './data/items';
import { botAction } from './game/bot';
import { applyAction } from './game/engine';
import { createGame, type GameConfig } from './game/setup';
import type { Action, GameState } from './game/state';
import { Rng } from './rng';

/** 지금 장면은 이만큼, 지난 장면은 조금씩 돌며 마지막 값만큼 */
export const OUTLOOK_NOW = 200;
export const OUTLOOK_PASSES: readonly number[] = [24, 60, 120];
/** 이보다 작은 변화는 돌려 본 결과의 흔들림일 수 있어 말하지 않음 */
export const OUTLOOK_SWING = 0.2;
const CHUNK = 6;
/** 견주는 장면 수 (긴 판도 오래 걸리지 않게) */
export const OUTLOOK_POINTS = 13;

export interface OutlookJob {
  /** 몇 번째 장면 */
  point: number;
  from: number;
  games: number;
}

/** 셈할 장면: 판 시작, 차례가 넘어간 때 가운데 고르게 뽑은 것, 지금 */
export function outlookPoints(config: GameConfig, actions: readonly Action[]): { turn: number; at: number }[] {
  let s = createGame(config).state;
  const all = [{ turn: s.turn.number, at: 0 }];
  actions.forEach((a, i) => {
    const before = s.turn.number;
    s = applyAction(s, a).state;
    if (s.turn.number !== before) all.push({ turn: s.turn.number, at: i + 1 });
  });
  // 지금이 차례 도중이면 그 차례의 시작 대신 지금을
  if (actions.length > all[all.length - 1].at) {
    if (all.length > 1) all.pop();
    all.push({ turn: s.turn.number, at: actions.length });
  }
  if (all.length <= OUTLOOK_POINTS) return all;
  return Array.from({ length: OUTLOOK_POINTS }, (_, i) => all[Math.round((i * (all.length - 1)) / (OUTLOOK_POINTS - 1))]);
}

/** at번째 행동까지 한 장면들 (at은 작은 것부터) */
export function outlookStates(config: GameConfig, actions: readonly Action[], at: readonly number[]): GameState[] {
  let s = createGame(config).state;
  let done = 0;
  return at.map((n) => {
    for (; done < n; done++) s = applyAction(s, actions[done]).state;
    return s;
  });
}

/** from번째 주사위부터 games판 돌려, 사람마다 1위를 한(팀전이면 그 편이 이긴) 판 수. keep = 손패를 아는 사람 */
export function outlookWins(s: GameState, keep: number | null, games: number, from = 0): number[] {
  const wins = s.players.map(() => 0);
  for (let k = from; k < from + games; k++) {
    let st = s;
    if (s.pending.kind !== 'over') {
      const rng = new Rng((0x51ed + k * 7919) >>> 0);
      const players = s.players.map((p) => (p.id === keep ? p : { ...p, hand: p.hand.map(() => drawItem(rng, s.itemPool)) }));
      st = { ...s, players, rng: rng.state, rigged: [] };
      for (let guard = 0; guard < 4000 && st.pending.kind !== 'over'; guard++) st = applyAction(st, botAction(st)).state;
    }
    const first = st.ranking?.[0];
    if (st.forfeit || first === undefined) continue;
    st.players.forEach((p, i) => p.alliance === st.players[first].alliance && wins[i]++);
  }
  return wins;
}

/** 일감을 나눠 주고 결과를 모음. 지금 장면을 먼저 다 재고, 지난 장면은 모두 조금씩 여러 번 */
export class Outlook {
  private queue: OutlookJob[] = [];
  private wins: number[][];
  private games: number[];
  private spent = 0;
  private total = 0;

  constructor(
    readonly points: number,
    readonly players: number,
  ) {
    this.wins = Array.from({ length: points }, () => Array<number>(players).fill(0));
    this.games = Array<number>(points).fill(0);
    const add = (point: number, from: number, to: number) => {
      for (let k = from; k < to; k += CHUNK) this.queue.push({ point, from: k, games: Math.min(CHUNK, to - k) });
    };
    add(points - 1, 0, OUTLOOK_NOW);
    OUTLOOK_PASSES.forEach((to, i) => {
      for (let p = points - 2; p >= 0; p--) add(p, i ? OUTLOOK_PASSES[i - 1] : 0, to);
    });
    this.total = this.queue.reduce((n, j) => n + j.games, 0);
  }

  take(): OutlookJob | null {
    return this.queue.shift() ?? null;
  }

  put(j: OutlookJob, wins: readonly number[]): void {
    wins.forEach((n, i) => (this.wins[j.point][i] += n));
    this.games[j.point] += j.games;
    this.spent += j.games;
  }

  get done(): boolean {
    return this.spent >= this.total;
  }

  get progress(): number {
    return this.spent / this.total;
  }

  /** 사람마다 1위 확률(0~1). 아직 돌린 것이 없으면 null */
  rates(point: number): number[] | null {
    const n = this.games[point];
    return n ? this.wins[point].map((w) => w / n) : null;
  }

  /** until번째 장면까지에서, 앞 장면보다 가장 크게 오른 곳. 다 재기 전이거나 크게 움직인 데가 없으면 null */
  swing(until = this.points - 1): { point: number; player: number; from: number; to: number } | null {
    if (!this.done) return null;
    let best: { point: number; player: number; from: number; to: number } | null = null;
    for (let p = 1; p <= until; p++) {
      const [a, b] = [this.rates(p - 1)!, this.rates(p)!];
      b.forEach((to, player) => {
        const up = to - a[player];
        if (up >= OUTLOOK_SWING && (!best || up > best.to - best.from)) best = { point: p, player, from: a[player], to };
      });
    }
    return best;
  }
}

/** 확률을 적는 말: 돌려 본 만큼만 믿을 수 있으니 0과 100은 「1% 안 됨」처럼 */
export function outlookPercent(rate: number, over = false): string {
  if (over) return rate > 0 ? '1위' : '-';
  const n = Math.round(rate * 100);
  return n < 1 ? '1% 미만' : n > 99 ? '99% 넘음' : `${n}%`;
}
