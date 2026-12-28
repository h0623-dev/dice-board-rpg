import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOM,
  GameReview,
  REVIEW_STAGES,
  applyAction,
  botAction,
  createGame,
  defaultSeats,
  easyBotAction,
  legalActions,
  packReplay,
  replayStateAt,
  reviewGame,
  reviewSpots,
  roomConfig,
  type Action,
  type ReplayRecord,
  type ReviewJob,
  type ReviewSpot,
} from '../src/rules';

function record(seed: number, mapId = 'gate-corridor'): ReplayRecord {
  const { config } = roomConfig({ ...DEFAULT_ROOM, mapId }, defaultSeats(seed), seed);
  let s = createGame(config).state;
  const acts: Action[] = [];
  while (s.pending.kind !== 'over' && acts.length < 900) {
    const a = s.pending.player === 0 ? easyBotAction(s) : botAction(s);
    acts.push(a);
    s = applyAction(s, a).state;
  }
  return packReplay(config, acts, '2026-12-28T00:00:00.000Z');
}

/** 셈 대신 정해 둔 확률로. pickLast면 뒤에서부터 돌려 차례가 결과에 영향을 주는지 봄 */
function drive(spots: ReviewSpot[], rate: (spot: number, choice: number) => number, reverse = false): { g: GameReview; steps: number[] } {
  const g = new GameReview(spots);
  const steps = [g.progress];
  while (!g.done) {
    const jobs: ReviewJob[] = [];
    for (let j = g.take(); j; j = g.take()) jobs.push(j);
    expect(jobs.length).toBeGreaterThan(0);
    if (reverse) jobs.reverse();
    for (const j of jobs) {
      // 판 번호로 고르게 나눠, 묶음이 어떻게 나뉘든 합이 확률과 맞게
      const upto = (n: number) => Math.floor(n * rate(j.spot, j.choice) + 1e-9);
      g.put(j, upto(j.from + j.games) - upto(j.from));
      steps.push(g.progress);
    }
  }
  return { g, steps };
}

const spot = (at: number, pick: number, bot: number, choices: number[]): ReviewSpot => ({ at, turn: at, pick, bot, choices });

describe('되짚을 장면', () => {
  const r = record(1);
  const { spots, states } = reviewSpots(r, 0);

  it('그 자리가 둘 이상 중에 고른 곳만, 그때의 상태 그대로', () => {
    expect(spots.length).toBeGreaterThan(0);
    expect(states).toHaveLength(spots.length);
    spots.forEach((x, i) => {
      expect(states[i]).toEqual(replayStateAt(r, x.at));
      const legal = legalActions(states[i]);
      expect(legal[x.pick]).toEqual(r.actions[x.at]);
      expect(x.choices).toContain(x.pick);
      if (x.bot >= 0) expect(x.choices).toContain(x.bot);
      expect(new Set(x.choices).size).toBe(x.choices.length);
      expect(x.choices.length).toBeGreaterThan(1);
      expect(x.choices.length).toBeLessThanOrEqual(6);
      for (const c of x.choices) expect(legal[c]).toBeDefined();
    });
  });
});

describe('아쉬운 수 고르기', () => {
  it('차이가 큰 차례로 셋까지, 차이가 작으면 말하지 않음', () => {
    const spots = [0.6, 0.35, 0.5, 0.32, 0.8].map((_, i) => spot(i * 3, 0, 0, [0, 1, 2]));
    const best = [0.6, 0.35, 0.5, 0.32, 0.8];
    const { g } = drive(spots, (s, c) => (c === 0 ? 0.3 : c === 1 ? best[s] : 0.1));
    expect(g.findings.map((f) => [f.at, f.kind, f.mine, f.other, f.mineRate, f.otherRate])).toEqual([
      [12, 'miss', 0, 1, 30, 80],
      [0, 'miss', 0, 1, 30, 60],
      [6, 'miss', 0, 1, 30, 50],
    ]);
  });

  it('봇과 다르게 두어 더 나았던 수는 따로 하나', () => {
    const { g } = drive([spot(4, 1, 0, [1, 0, 2])], (_, c) => [0.2, 0.7, 0.5][c]);
    expect(g.findings).toEqual([{ at: 4, turn: 4, kind: 'good', mine: 1, other: 0, mineRate: 70, otherRate: 20 }]);
  });

  it('봇과 같은 가장 좋은 수였으면 아무 말도 안 함', () => {
    expect(drive([spot(4, 1, 1, [1, 0])], (_, c) => [0.2, 0.7][c]).g.findings).toEqual([]);
  });

  it('첫 단계에서 우연히 크게 나온 것은 다시 재서 걸러 냄', () => {
    const g = new GameReview([spot(1, 0, 0, [0, 1])]);
    let games = 0;
    while (!g.done) {
      const j = g.take();
      if (!j) break;
      const first = games < REVIEW_STAGES[0].games * 2;
      games += j.games;
      // 첫 단계에서는 다른 수가 크게 앞서지만, 다시 재면 같음
      g.put(j, first && j.choice === 0 ? 0 : j.games / 2);
    }
    expect(g.findings).toEqual([]);
  });

  it('일감을 돌리는 차례가 달라도 결과가 같고, 진행은 뒤로 가지 않음', () => {
    const spots = Array.from({ length: 9 }, (_, i) => spot(i, 0, 1, [0, 1, 2]));
    const rate = (s: number, c: number) => ((s * 7 + c * 5) % 11) / 11;
    const a = drive(spots, rate);
    expect(drive(spots, rate, true).g.findings).toEqual(a.g.findings);
    a.steps.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(a.steps[i - 1] ?? 0));
    expect(a.steps[a.steps.length - 1]).toBe(1);
  });

  it('고른 장면이 없으면 바로 끝남', () => {
    const g = new GameReview([]);
    expect(g.done).toBe(true);
    expect(g.take()).toBeNull();
    expect(g.progress).toBe(1);
  });
});

it('실제 판을 끝까지 되짚으면 고른 수가 기록과 맞음', () => {
  const r = record(8);
  const list = reviewGame(r, 0);
  expect(list.length).toBeGreaterThan(0);
  for (const f of list) {
    const legal = legalActions(replayStateAt(r, f.at));
    expect(legal[f.mine]).toEqual(r.actions[f.at]);
    expect(f.other).not.toBe(f.mine);
    expect(legal[f.other]).toBeDefined();
    if (f.kind === 'miss') expect(f.otherRate).toBeGreaterThan(f.mineRate);
    else expect(f.mineRate).toBeGreaterThan(f.otherRate);
  }
}, 40000);
