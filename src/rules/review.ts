// 「되짚기」 [제안 2026-12-28]: 끝난 판에서 내가 고른 수마다 다른 수와 1위 확률을 견줘, 가장 아쉬웠던 수를 찾음.
// 한 번에 다 재면 오래 걸리므로 세 번에 나눔: 모두 조금씩 → 의심스러운 곳만 더 → 남은 곳을 많이.
// 단계마다 새 주사위로 다시 재고 마지막 단계의 값만 보여 줌 (우연히 크게 나온 것을 고르지 않게).
import { applyAction } from './game/engine';
import { botAction } from './game/bot';
import { legalActions } from './game/legal';
import { createGame } from './game/setup';
import type { Action, GameState } from './game/state';
import { winCount } from './puzzle';
import { replayConfig, type ReplayRecord } from './replay';

/** 단계마다: 한 수에 돌리는 판 수, 다음 단계로 넘기는 장면 수와 최소 차이 */
export const REVIEW_STAGES = [
  { games: 24, keep: 6, gap: 0.1 },
  { games: 72, keep: 4, gap: 0.08 },
  { games: 200, keep: 3, gap: 0.1 },
] as const;
/** 첫 단계 전체 판 수. 고른 장면이 많은 긴 판은 한 수에 돌리는 판을 줄여 이만큼으로 맞춤 (적어도 12판) */
const FIRST_TOTAL = 2000;
/** 한 장면에서 견주는 수 (너무 많으면 종류마다 하나씩) */
const MAX_CHOICES = 6;
/** 일감 하나의 판 수 */
const CHUNK = 8;

/** 내가 고른 장면 하나 */
export interface ReviewSpot {
  /** 기록의 몇 번째 수 */
  at: number;
  turn: number;
  /** 내가 고른 수·봇이라면 고를 수 (legalActions의 번호) */
  pick: number;
  bot: number;
  /** 견줄 수들 (pick·bot 포함) */
  choices: number[];
}

export interface ReviewJob {
  spot: number;
  choice: number;
  from: number;
  games: number;
  seed: number;
}

export interface ReviewFinding {
  at: number;
  turn: number;
  /** 아쉬운 수: 내 수보다 other가 좋음. 좋은 수: 봇이 고를 other보다 내 수가 좋음 */
  kind: 'miss' | 'good';
  mine: number;
  other: number;
  /** 1위 확률 % (마지막 단계의 값) */
  mineRate: number;
  otherRate: number;
}

const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
/** 칸·칸 수만 다른 수는 한 종류로 */
const kindOf = (a: Action) => `${a.type}|${'item' in a ? a.item : ''}|${'unit' in a ? a.unit : ''}|${'chessman' in a ? a.chessman : ''}|${a.type === 'branch' || a.type === 'attack' ? JSON.stringify(a) : ''}`;

/** 이 자리가 둘 이상 중에 고른 장면들과 그때의 상태 */
export function reviewSpots(r: ReplayRecord, seat: number): { spots: ReviewSpot[]; states: GameState[] } {
  const spots: ReviewSpot[] = [];
  const states: GameState[] = [];
  let s = createGame(replayConfig(r)).state;
  r.actions.forEach((a, at) => {
    if (s.pending.kind !== 'over' && s.pending.player === seat) {
      const legal = legalActions(s);
      const pick = legal.findIndex((x) => same(x, a));
      if (legal.length > 1 && pick >= 0) {
        const base = botAction(s);
        const bot = legal.findIndex((x) => same(x, base));
        const choices = [pick];
        if (bot >= 0 && bot !== pick) choices.push(bot);
        const seen = new Set(choices.map((i) => kindOf(legal[i])));
        legal.forEach((x, i) => {
          if (choices.length >= MAX_CHOICES || seen.has(kindOf(x))) return;
          seen.add(kindOf(x));
          choices.push(i);
        });
        // 같은 카드를 다른 칸에 놓는 것뿐이면 견줄 것이 없음
        if (choices.length > 1) {
          spots.push({ at, turn: s.turn.number, pick, bot, choices });
          states.push(s);
        }
      }
    }
    s = applyAction(s, a).state;
  });
  return { spots, states };
}

/** 일감 하나 돌리기: 1위를 한 판 수 */
export function runReviewJob(states: readonly GameState[], seat: number, j: ReviewJob): number {
  const s = states[j.spot];
  return winCount(s, legalActions(s)[j.choice], seat, j.games, j.seed, j.from);
}

/** 일감을 나눠 주고 결과를 모음. 일감은 어디서(웹 작업자 여럿) 어떤 차례로 돌려도 결과가 같음 */
export class GameReview {
  readonly findings: ReviewFinding[] = [];
  done = false;
  private stage = 0;
  private queue: ReviewJob[] = [];
  private open = 0;
  private wins = new Map<string, number>();
  private plan: { spot: number; choices: number[] }[];
  private games = 0;
  private spent = 0;
  private total = 0;

  constructor(readonly spots: readonly ReviewSpot[]) {
    this.plan = spots.map((x, spot) => ({ spot, choices: x.choices }));
    this.fill();
  }

  /** 다음 일감. 이 단계의 일감이 다 나갔으면 null (결과가 모이면 다음 단계가 열림) */
  take(): ReviewJob | null {
    const j = this.queue.shift() ?? null;
    if (j) this.open += 1;
    return j;
  }

  put(j: ReviewJob, wins: number): void {
    const key = `${j.spot}|${j.choice}`;
    this.wins.set(key, (this.wins.get(key) ?? 0) + wins);
    this.open -= 1;
    this.spent += j.games;
    if (!this.queue.length && !this.open) this.next();
  }

  /** 0~1. 단계마다 몫을 정해 두어 뒤로 가지 않음 */
  get progress(): number {
    if (this.done) return 1;
    const share = [0.5, 0.25, 0.25];
    const before = share.slice(0, this.stage).reduce((a, b) => a + b, 0);
    return before + share[this.stage] * (this.total ? this.spent / this.total : 0);
  }

  private fill(): void {
    const rows = this.plan.reduce((n, x) => n + x.choices.length, 0);
    const full = REVIEW_STAGES[this.stage].games;
    const games = this.stage === 0 ? Math.max(12, Math.min(full, Math.floor(FIRST_TOTAL / Math.max(1, rows)))) : full;
    this.games = games;
    this.wins.clear();
    this.queue = this.plan.flatMap(({ spot, choices }) =>
      choices.flatMap((choice) => Array.from({ length: Math.ceil(games / CHUNK) }, (_, k) => ({ spot, choice, from: k * CHUNK, games: Math.min(CHUNK, games - k * CHUNK), seed: (this.spots[spot].at * 104_729 + this.stage * 50_000_017 + 11) >>> 0 }))),
    );
    this.spent = 0;
    this.total = this.queue.reduce((n, j) => n + j.games, 0);
    if (!this.queue.length) this.done = true;
  }

  private next(): void {
    const { keep, gap } = REVIEW_STAGES[this.stage];
    const rate = (spot: number, choice: number) => (this.wins.get(`${spot}|${choice}`) ?? 0) / this.games;
    type Found = { spot: number; kind: ReviewFinding['kind']; others: number[]; mine: number; gap: number };
    const found = this.plan.map(({ spot, choices }): Found => {
      const x = this.spots[spot];
      const mine = rate(spot, x.pick);
      const others = choices.filter((c) => c !== x.pick).sort((a, b) => rate(spot, b) - rate(spot, a));
      const lost = rate(spot, others[0]) - mine;
      // 봇과 다르게 두었는데 더 나았던 수
      if (lost < 0 && x.bot >= 0 && x.bot !== x.pick) return { spot, kind: 'good', others: [x.bot], mine, gap: mine - rate(spot, x.bot) };
      return { spot, kind: 'miss', others, mine, gap: lost };
    }).filter((f) => f.gap >= gap).sort((a, b) => b.gap - a.gap);
    const last = this.stage === REVIEW_STAGES.length - 1;
    const pick = [...found.filter((f) => f.kind === 'miss').slice(0, keep), ...found.filter((f) => f.kind === 'good').slice(0, last ? 1 : 2)];
    if (last) {
      const pc = (v: number) => Math.round(v * 100);
      this.findings.push(...pick.map((f) => ({ at: this.spots[f.spot].at, turn: this.spots[f.spot].turn, kind: f.kind, mine: this.spots[f.spot].pick, other: f.others[0], mineRate: pc(f.mine), otherRate: pc(rate(f.spot, f.others[0])) })));
      this.done = true;
      return;
    }
    this.stage += 1;
    this.plan = pick.map((f) => ({ spot: f.spot, choices: [this.spots[f.spot].pick, ...f.others.slice(0, this.stage === 1 ? 2 : 1)] }));
    this.fill();
  }
}

/** 처음부터 끝까지 한자리에서 (시험·웹 작업자가 없을 때) */
export function reviewGame(r: ReplayRecord, seat: number): ReviewFinding[] {
  const { spots, states } = reviewSpots(r, seat);
  const g = new GameReview(spots);
  while (!g.done) {
    const j = g.take();
    if (j) g.put(j, runReviewJob(states, seat, j));
  }
  return g.findings;
}
