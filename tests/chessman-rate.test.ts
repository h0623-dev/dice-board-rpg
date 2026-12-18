import { describe, expect, it } from 'vitest';
import { RATE_MIN_GAMES, chessmanRanking, emptySave } from '../src/rules/chronicle';

describe('체스맨별 전적 정렬', () => {
  const save = {
    ...emptySave(),
    chessmen: {
      a: { games: 10, wins: 3 },
      b: { games: 4, wins: 3 },
      c: { games: 2, wins: 2 },
      d: { games: RATE_MIN_GAMES, wins: 3 },
    },
  };
  it('많이 낸 순', () => {
    expect(chessmanRanking(save).map((x) => x.id)).toEqual(['a', 'b', 'd', 'c']);
  });
  it('승률 순: 3판 이상 먼저, 적게 낸 체스맨은 뒤', () => {
    expect(chessmanRanking(save, 'rate').map((x) => x.id)).toEqual(['d', 'b', 'a', 'c']);
  });
});
