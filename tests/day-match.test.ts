import { describe, expect, it } from 'vitest';
import {
  DAY_TEAMS,
  DAY_TURNS,
  GUESS_KEPT,
  applyAction,
  createGame,
  dailyConfig,
  dayMatch,
  emptySave,
  guessDay,
  guessOn,
  guessTrail,
  parseGuess,
  parseSave,
  settleGuess,
  shiftDay,
  type GuessRecord,
} from '../src/rules';

const DAY = '2026-12-30';

describe('오늘의 승부', () => {
  it('같은 날이면 같은 판, 다른 날이면 다른 판이고, 끝까지 가서 이긴 쪽이 있다', () => {
    expect(dayMatch(DAY)).toEqual(dayMatch(DAY));
    const seeds = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const day = shiftDay(DAY, i);
      const m = dayMatch(day);
      seeds.add(m.config.seed);
      expect(m.config.players.length).toBe(DAY_TEAMS);
      expect(m.config.map.id).not.toBe(dailyConfig(day).config.map.id);
      expect(m.turns).toBeGreaterThanOrEqual(DAY_TURNS[0]);
      expect(m.turns).toBeLessThanOrEqual(DAY_TURNS[1]);
      let s = createGame(m.config).state;
      for (const a of m.actions) s = applyAction(s, a).state;
      expect(s.pending.kind).toBe('over');
      expect(s.ranking![0]).toBe(m.winner);
    }
    expect(seeds.size).toBe(12);
  });

  it('하루에 한 번만 고르고, 끝까지 봐야 적힌다', () => {
    let r = guessDay(undefined, DAY, 1, 2);
    expect(guessOn(r, DAY)).toMatchObject({ pick: 1, won: 2, open: true });
    expect(r.tries).toBe(0);
    expect(guessDay(r, DAY, 2, 2)).toBe(r);
    r = settleGuess(r);
    expect(r).toMatchObject({ open: null, tries: 1, hits: 0, run: 0 });
    expect(guessDay(r, DAY, 2, 2)).toBe(r);
    expect(settleGuess(r)).toBe(r);
    // 실제로 본 결과가 있으면 그것으로
    expect(settleGuess(guessDay(undefined, DAY, 1, 2), 1).hits).toBe(1);
  });

  it('이어서 맞힌 수는 쉰 날에 끊기지 않고 틀리면 끊기며, 보다 만 지난 판은 다음에 고를 때 적힌다', () => {
    let r: GuessRecord | undefined;
    const play = (i: number, pick: number, won: number) => (r = settleGuess(guessDay(r, shiftDay(DAY, i), pick, won)));
    play(0, 1, 1);
    play(1, 0, 0);
    play(5, 2, 2);
    expect(r).toMatchObject({ tries: 3, hits: 3, run: 3, best: 3 });
    play(6, 2, 0);
    expect(r).toMatchObject({ tries: 4, hits: 3, run: 0, best: 3 });
    r = guessDay(r, shiftDay(DAY, 7), 1, 1);
    r = guessDay(r, shiftDay(DAY, 8), 0, 1);
    expect(r).toMatchObject({ tries: 5, hits: 4, run: 1, open: { day: shiftDay(DAY, 8) } });
    expect(guessTrail(r, shiftDay(DAY, 8), 9)).toEqual([true, true, null, null, null, true, false, true, null]);
  });

  it('오래된 날은 지우고, 연대기에 함께 저장되며, 망가진 값은 버린다', () => {
    let r: GuessRecord | undefined;
    for (let i = 0; i < GUESS_KEPT + 9; i++) r = settleGuess(guessDay(r, shiftDay(DAY, i), 0, 0));
    expect(Object.keys(r!.days).length).toBe(GUESS_KEPT);
    expect(r!.tries).toBe(GUESS_KEPT + 9);
    const back = parseSave(JSON.stringify({ ...emptySave(), guess: r }));
    expect(back.guess).toEqual(r);
    expect(parseSave(JSON.stringify(emptySave())).guess).toBeUndefined();
    expect(parseGuess({ tries: 'x', days: 3 })).toBeNull();
    expect(parseGuess({ tries: 2, hits: 9, run: 9, best: 9, days: { 엉뚱: [1, 1], [DAY]: [1, 99] }, open: { day: DAY, pick: -1, won: 0 } })).toEqual({ open: null, days: {}, tries: 2, hits: 2, run: 2, best: 2 });
  });
});
