import { describe, expect, it } from 'vitest';
import { addGame, chronicleEntry, emptySave, rankTrend, sampleConfig, simulate, trendWins, type ChronicleEntry } from '../src/rules';

const base = chronicleEntry(simulate(sampleConfig(2, 4)).state, [0], '2026-12-17T00:00:00Z', 10 ** 7);
/** 사람이 rank 등인 4인 판 */
const game = (rank: number, forfeit = false): ChronicleEntry => ({
  ...base,
  forfeit,
  rows: [1, 2, 3, 4].map((r) => ({ ...base.rows[0], name: `p${r}`, rank: r, human: r === rank })),
});

describe('순위 흐름', () => {
  it('오래된 판부터, 1위는 높이 1·꼴찌는 0, 몰수는 0', () => {
    let save = emptySave();
    for (const g of [game(1), game(4), game(2), game(1, true)]) save = addGame(save, g);
    const t = rankTrend(save);
    expect(t.map((p) => p.rank)).toEqual([1, 4, 2, 1]);
    expect(t.map((p) => Math.round(p.height * 100))).toEqual([100, 0, 67, 0]);
    expect(t.map((p) => p.won)).toEqual([true, false, false, false]);
    expect(t[3].forfeit).toBe(true);
  });

  it('최근 n판만, 최근 10판·그 전 10판 이긴 수', () => {
    let save = emptySave();
    for (let i = 0; i < 25; i++) save = addGame(save, game(i < 15 ? 3 : 1));
    const t = rankTrend(save, 20);
    expect(t).toHaveLength(20);
    expect(trendWins(t)).toEqual({ recent: 10, before: 0 });
    expect(trendWins(t.slice(-12))).toEqual({ recent: 10, before: null });
  });
});
