import { describe, expect, it } from 'vitest';
import { MAPS, addDaily, addGame, chronicleEntry, createGame, dailyConfig, dailySeed, dayKey, emptySave, parseDaily, parseSave, simulate } from '../src/rules';

describe('오늘의 도전', () => {
  it('같은 날은 같은 판, 다른 날은 다른 시드', () => {
    const a = dailyConfig('2026-12-14', '등불');
    const b = dailyConfig('2026-12-14', '등불');
    expect(a).toEqual(b);
    expect(a.humans).toEqual([0]);
    expect(a.config.players[0].name).toBe('등불');
    expect(a.config.players).toHaveLength(4);
    expect(dailySeed('2026-12-14')).not.toBe(dailySeed('2026-12-15'));
    expect(createGame(a.config).state.pending.kind).not.toBe('over');
  });

  it('날짜가 바뀌면 맵이 고루 돌아감', () => {
    const maps = new Set<string>();
    for (let d = 1; d <= 28; d++) maps.add(dailyConfig(`2027-01-${String(d).padStart(2, '0')}`).config.map.id);
    expect(maps.size).toBeGreaterThanOrEqual(Math.min(4, MAPS.length));
  });

  it('현지 날짜 글', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('그날 최고 순위만 남고, 날이 바뀌면 새로', () => {
    let r = addDaily(null, '2026-12-14', 3, 20);
    r = addDaily(r, '2026-12-14', 1, 30);
    r = addDaily(r, '2026-12-14', 1, 25);
    r = addDaily(r, '2026-12-14', 2, 10);
    expect(r).toEqual({ day: '2026-12-14', tries: 4, bestRank: 1, bestTurns: 25 });
    expect(addDaily(r, '2026-12-15', 4, 40)).toEqual({ day: '2026-12-15', tries: 1, bestRank: 4, bestTurns: 40 });
  });

  it('연대기 저장 글을 거쳐도 남고, 깨진 값은 버림', () => {
    const s0 = simulate(dailyConfig('2026-12-14').config).state;
    const save = { ...addGame(emptySave(), chronicleEntry(s0, [0], 'x')), daily: addDaily(null, '2026-12-14', 2, 30) };
    expect(parseSave(JSON.stringify(save)).daily).toEqual(save.daily);
    expect(parseSave(JSON.stringify({ version: 1 })).daily).toBeNull();
    expect(parseDaily({ day: 'x', tries: 1, bestRank: 1, bestTurns: 1 })).toBeNull();
    expect(parseDaily({ day: '2026-12-14', tries: 0, bestRank: 1, bestTurns: 1 })).toBeNull();
  });
});
