import { describe, expect, it } from 'vitest';
import { CHESSMEN, DEFAULT_ROOM, FormationTrial, TRIAL_PLAYERS, summonCost, trialGrade, trialRate, type TrialStats, type UnitConfig } from '../src/rules';

const byCost = [...CHESSMEN].sort((a, b) => summonCost(b) - summonCost(a)).map((c) => c.id);
const team = (ids: string[]): UnitConfig[] => [
  { members: [{ chessman: ids[0], slot: 'attack' }, { chessman: ids[1], slot: 'defense' }, { chessman: ids[2], slot: 'intellect' }] },
  { members: [{ chessman: ids[3], slot: 'attack' }] },
];
const run = (units: UnitConfig[], games: number, room = DEFAULT_ROOM): TrialStats => {
  const t = new FormationTrial(units, room, games);
  while (!t.done) t.step();
  return t.stats;
};

describe('편성 시험', () => {
  it('정한 판 수만큼 돌고 수가 서로 맞음', () => {
    const units = team(byCost);
    const copy = structuredClone(units);
    const t = run(units, 12);
    expect(t.games).toBe(12);
    expect(t.ranks).toHaveLength(TRIAL_PLAYERS);
    expect(t.ranks.reduce((a, b) => a + b, 0) + t.unfinished).toBe(12);
    expect(t.teams).toHaveLength(2);
    expect(t.teams.reduce((n, x) => n + x.battles, 0)).toBe(t.battles);
    expect(t.teams.reduce((n, x) => n + x.wins, 0)).toBe(t.wins);
    expect(t.teams.reduce((n, x) => n + x.goals, 0)).toBe(t.ranks[0]);
    expect(t.battles).toBeGreaterThan(0);
    // 받은 편성을 바꾸지 않음
    expect(units).toEqual(copy);
  });

  it('같은 편성·같은 방이면 결과가 늘 같음', () => {
    expect(run(team(byCost), 6)).toEqual(run(team(byCost), 6));
  });

  it('비싼 체스맨 팀이 싼 팀보다 전투를 훨씬 많이 이김', () => {
    const [a, b] = [run(team(byCost), 25), run(team(byCost.slice(-4)), 25)];
    expect(trialRate(a.wins, a.battles)).toBeGreaterThan(trialRate(b.wins, b.battles) + 15);
  });

  it('팀전 방·전투 없는 방·무작위 맵에서도 개인전으로 돌아감', () => {
    const t = run(team(byCost), 3, { ...DEFAULT_ROOM, mode: '2v2', noBattle: true, randomMap: true });
    expect(t.games).toBe(3);
  });

  it('판정 경계와 빈 편성', () => {
    const s = (first: number): TrialStats => ({ games: 100, ranks: [first, 0, 0, 0], unfinished: 100 - first, battles: 0, wins: 0, teams: [] });
    expect([15, 16, 34, 35].map((n) => trialGrade(s(n)))).toEqual(['weak', 'normal', 'normal', 'strong']);
    expect(trialRate(0, 0)).toBe(0);
    expect(() => new FormationTrial([], DEFAULT_ROOM)).toThrow();
  });
});
