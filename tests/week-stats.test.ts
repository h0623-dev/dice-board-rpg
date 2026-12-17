import { describe, expect, it } from 'vitest';
import { addGame, emptySave, weekStats, type ChronicleEntry } from '../src/rules/chronicle';

const g = (at: Date, won: boolean, oil: number): ChronicleEntry => ({
  at: at.toISOString(),
  mapId: 'm',
  mapName: '맵',
  turns: 20,
  team: false,
  oil,
  rows: [
    { name: won ? '나' : '봇', human: won, rank: 1, side: 0, distance: 0, battleWins: 0, gp: 0 },
    { name: won ? '봇' : '나', human: !won, rank: 2, side: 1, distance: 0, battleWins: 0, gp: 0 },
  ],
});

describe('이번 주 기록', () => {
  it('월요일부터 셈, 지난주는 따로', () => {
    const now = new Date(2026, 11, 17, 12); // 목요일
    let s = emptySave();
    s = addGame(s, g(new Date(2026, 11, 14, 9), true, 100)); // 이번 주 월요일
    s = addGame(s, g(new Date(2026, 11, 16, 20), false, 30));
    s = addGame(s, g(new Date(2026, 11, 13, 23), true, 70)); // 지난주 일요일
    s = addGame(s, g(new Date(2026, 11, 2, 10), true, 50)); // 두 주 전
    expect(weekStats(s, now)).toEqual({ games: 2, wins: 1, oil: 130, lastGames: 1, lastWins: 1 });
    expect(weekStats(emptySave(), now)).toEqual({ games: 0, wins: 0, oil: 0, lastGames: 0, lastWins: 0 });
  });
});
