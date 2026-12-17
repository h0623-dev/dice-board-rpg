import { describe, expect, it } from 'vitest';
import { addGame, chessmanBestMap, emptySave, type ChronicleEntry } from '../src/rules/chronicle';

const g = (mapId: string, mapName: string, won: boolean, chessmen: string[]): ChronicleEntry => ({
  at: 'x',
  mapId,
  mapName,
  turns: 20,
  team: false,
  oil: 0,
  chessmen,
  rows: [
    { name: won ? '나' : '봇', human: won, rank: 1, side: 0, distance: 0, battleWins: 0, gp: 0 },
    { name: won ? '봇' : '나', human: !won, rank: 2, side: 1, distance: 0, battleWins: 0, gp: 0 },
  ],
});

describe('잘 맞은 맵', () => {
  it('가장 많이 이긴 맵, 이긴 적 없으면 null', () => {
    let s = emptySave();
    s = addGame(s, g('a', '가 맵', false, ['k1']));
    expect(chessmanBestMap(s, 'k1')).toBeNull();
    s = addGame(s, g('a', '가 맵', true, ['k1']));
    s = addGame(s, g('b', '나 맵', true, ['k1', 'k2']));
    s = addGame(s, g('b', '나 맵', true, ['k1']));
    expect(chessmanBestMap(s, 'k1')).toEqual({ mapName: '나 맵', games: 2, wins: 2 });
    expect(chessmanBestMap(s, 'k2')).toEqual({ mapName: '나 맵', games: 1, wins: 1 });
    expect(chessmanBestMap(s, 'k3')).toBeNull();
  });
});
