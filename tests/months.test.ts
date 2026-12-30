import { describe, expect, it } from 'vitest';
import {
  CHESSMEN,
  MAPS,
  MAX_ENTRIES,
  MAX_MONTHS,
  addGame,
  addMonth,
  emptySave,
  lookBack,
  lookBackName,
  monthsOf,
  parseMonths,
  parseSave,
  periodsOf,
  weekKey,
  weekMap,
  type ChronicleEntry,
  type ChronicleSave,
} from '../src/rules';

const [A, B] = CHESSMEN.map((c) => c.id);
const row = (name: string, human: boolean, rank: number, battleWins = 1) => ({ name, human, rank, side: rank, distance: rank - 1, battleWins, gp: 10 });
const game = (d: Date, won: boolean, more: Partial<ChronicleEntry> = {}): ChronicleEntry => ({
  at: d.toISOString(),
  mapId: MAPS[0].id,
  mapName: MAPS[0].name,
  turns: 20,
  team: false,
  rows: won ? [row('나', true, 1, 2), row('보람', false, 2)] : [row('보람', false, 1), row('나', true, 2, 2)],
  oil: 10,
  chessmen: [A],
  ...more,
});

describe('돌아보기', () => {
  it('최근 판이 50판에서 잘려도 달마다 셈은 모두 남고, 해는 열두 달을 더한 것과 같다', () => {
    let s: ChronicleSave = emptySave();
    for (let i = 0; i < 200; i++) s = addGame(s, game(new Date(2026, Math.floor(i / 20), 1 + (i % 20), 12), i % 4 === 0, { turns: 30 - (i % 7), chessmen: i % 3 ? [A] : [A, B], mapId: MAPS[i % 3].id, luck: 40 + (i % 21) }));
    expect(s.entries).toHaveLength(MAX_ENTRIES);
    const months = monthsOf(s);
    expect(periodsOf(months)).toEqual({ months: Array.from({ length: 10 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`), years: ['2026'] });
    const y = lookBack(months, '2026')!;
    const list = periodsOf(months).months.map((k) => lookBack(months, k)!);
    const sum = (f: (l: (typeof list)[number]) => number) => list.reduce((n, l) => n + f(l), 0);
    expect([y.games, y.wins]).toEqual([s.games, s.wins]);
    expect([y.games, y.wins, y.turns, y.fights, y.oil, y.days]).toEqual([sum((l) => l.games), sum((l) => l.wins), sum((l) => l.turns), sum((l) => l.fights), sum((l) => l.oil), sum((l) => l.days)]);
    expect(y.chart).toEqual([...Array(10).fill(20), 0, 0]);
    expect(y.chess[0]).toEqual({ id: A, games: 200, wins: 50 });
    expect(y.maps.reduce((n, m) => n + m.games, 0)).toBe(200);
    expect(y.fast!.turns).toBe(24);
    expect(list[1].before).toBe(20);
    expect(list[0].before).toBeNull();
    // 저장했다 읽어도 같음
    expect(monthsOf(parseSave(JSON.stringify(s)))).toEqual(months);
  });

  it('예전 기록은 남은 최근 판에서 셈하고, 그 위에 이어서 더한다', () => {
    let s: ChronicleSave = emptySave();
    for (let i = 0; i < 6; i++) s = addGame(s, game(new Date(2026, 11, 20 + i, 9), true));
    const { months, ...old } = s;
    expect(monthsOf(old)).toEqual(months);
    const next = addGame(old, game(new Date(2026, 11, 30, 9), true));
    const l = lookBack(monthsOf(next), '2026-12')!;
    expect([l.games, l.best, l.days]).toEqual([7, 7, 7]);
    expect(l.chart).toHaveLength(31);
    expect(l.chart.flatMap((on, i) => (on ? [i + 1] : []))).toEqual([20, 21, 22, 23, 24, 25, 30]);
  });

  it('연승은 달을 넘겨 이어지고, 내 맵 판은 빼고, 이번 주의 맵은 한 이름으로 묶는다', () => {
    let s: ChronicleSave = emptySave();
    for (const d of [new Date(2026, 10, 29, 9), new Date(2026, 10, 30, 9), new Date(2026, 11, 1, 9)]) s = addGame(s, game(d, true));
    expect(lookBack(monthsOf(s), '2026-12')!.best).toBe(3);
    const before = monthsOf(s);
    s = addGame(s, game(new Date(2026, 11, 2, 9), false, { mapId: `my.${MAPS[0].id}..연습`, mapName: '연습' }));
    expect(monthsOf(s)).toEqual(before);
    for (const d of [new Date(2026, 11, 9, 9), new Date(2026, 11, 16, 9)]) s = addGame(s, game(d, false, { mapId: weekMap(weekKey(d)).id }));
    expect(lookBack(monthsOf(s), '2026-12')!.maps[0]).toMatchObject({ name: '이번 주의 맵', games: 2 });
  });

  it('두 해까지만 남기고, 깨진 장부는 버린다', () => {
    let m = {};
    for (let i = 0; i < 40; i++) m = addMonth(m, game(new Date(2026, i, 15), true), true);
    expect(Object.keys(m)).toHaveLength(MAX_MONTHS);
    expect(Object.keys(m).sort().pop()).toBe('2029-04');
    expect(addMonth({}, game(new Date(2026, 1, 1), true, { at: 'x' }), true)).toEqual({});
    for (const bad of [null, 3, [], { '2026-13': { games: 3 } }, { '2026-12': null }, { '2026-12': { games: -1 } }]) expect(parseMonths(bad)).toBeNull();
    const odd = parseMonths({ '2026-12': { games: 3, wins: 9, days: 'x', luck: 5, chess: { [A]: [2, 1], 없는말: [3, 3] }, maps: 7, met: { 보람: 'x' }, fast: { turns: 0, map: 'x' } } })!;
    const l = lookBack(odd, '2026-12')!;
    expect([l.wins, l.days, l.luck, l.fast, l.maps, l.met]).toEqual([3, 0, null, null, [], []]);
    expect(l.chess.map((c) => c.id)).toEqual([A]);
  });

  it('별명은 언제나 하나 나오고 한국어만 쓴다', () => {
    const seen = new Set<string>();
    for (const games of [1, 5, 12, 40])
      for (const wins of [0, 0.4, 1])
        for (const more of [{}, { best: 6 }, { online: 40 }, { days: 20 }, { fights: 200 }, { luck: 30 }, { luck: 70 }, { chess: [] }, { chess: [{ id: A, games, wins: 0 }] }, { chess: Array.from({ length: 12 }, () => ({ id: A, games: 1, wins: 0 })) }]) {
          const base = lookBack(addMonth({}, game(new Date(2026, 11, 3), true), true), '2026-12')!;
          const n = lookBackName({ ...base, games, wins: Math.round(games * wins), rate: Math.round(wins * 100), best: 1, fights: 0, ...more });
          seen.add(n.name);
          expect(n.name + n.why).not.toMatch(/[A-Za-z]|undefined|NaN/);
        }
    expect(seen.size).toBeGreaterThanOrEqual(10);
  });
});
