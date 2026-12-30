import { describe, expect, it } from 'vitest';
import { cleanMapId } from '../src/net/map-link';
import { freshWeekMap, mapChoices, mapLabel } from '../src/game/myMaps';
import {
  DEFAULT_ROOM,
  MAPS,
  MY_MAP_NAME_MAX,
  MapTrial,
  WEEK_THEMES,
  addGame,
  addRun,
  botAction,
  applyAction,
  chronicleEntry,
  createGame,
  defaultSeats,
  emptySave,
  isWeekMap,
  mapById,
  mapVerdict,
  ownGame,
  parseRuns,
  readMyMap,
  roomConfig,
  runOf,
  wasWeekMap,
  weekDaysLeft,
  weekKey,
  weekMap,
  weekMapCopy,
  type Action,
} from '../src/rules';

const DAY = 86_400_000;
const week = (n: number) => new Date(Date.UTC(2026, 11, 28) + n * 7 * DAY).toISOString().slice(0, 10);
/** 그 주 수요일 한낮 */
const mid = (n: number) => new Date(Date.UTC(2026, 11, 30, 3) + n * 7 * DAY);

/** 봇끼리 끝까지 둔 판 */
function play(mapId: string, seed: number) {
  const seats = defaultSeats(seed).map((s, i) => ({ ...s, kind: i < 2 ? ('bot' as const) : ('empty' as const) }));
  const { config } = roomConfig({ ...DEFAULT_ROOM, mapId }, seats, seed);
  let state = createGame(config).state;
  const actions: Action[] = [];
  while (state.pending.kind !== 'over') {
    const a = botAction(state);
    actions.push(a);
    state = applyAction(state, a).state;
  }
  return { config, state, actions };
}

describe('이번 주의 맵', () => {
  it('66주 동안 주제와 바탕의 짝이 모두 다르고, 번호가 바르며, 다시 만들어도 같음', () => {
    const pairs = new Set<string>();
    for (let n = 0; n < 66; n++) {
      const { id, theme } = weekMap(week(n));
      const m = readMyMap(id)!;
      expect(m.name).toBe(theme.name);
      expect(m.base.id).not.toBe('grand-march');
      expect(cleanMapId(id)).toBe(id);
      const tiles = mapById(id).tiles;
      for (const [kind, share] of theme.mix) expect(tiles.filter((t) => t.kind === kind).length).toBeGreaterThanOrEqual(Math.round(share * tiles.length * 0.7));
      pairs.add(`${theme.name}/${m.base.id}`);
    }
    expect(pairs.size).toBe(66);
    expect(weekMap(week(66)).theme).toBe(weekMap(week(0)).theme);
    expect(weekMap(week(-1)).id).toMatch(/^my\./);
  });

  it('첫 주의 맵은 앞으로도 그대로여야 함 (바뀌면 지난 판의 셈이 달라짐)', () => {
    expect(weekMap('2026-12-28').id).toBe('my.ring-woods.02d05r06a07b08d09d0ad0cl0dd0gh0hn0je0kd0lk0mb0ne0oa0po0qd0rd0sq0te0ud0va0xd0yd0zi11b13g14d15d16r17d18d19a1ad1bd1ca1da1er1ff1gf1hd1jd1kd1nr1oa1pd1sg1tp1ud1ve1wd1xa1yd1zd20r23r.보물 사냥길');
  });

  it('주제 이름은 12자까지, 한국어로만', () => {
    for (const t of WEEK_THEMES) {
      expect([...t.name].length).toBeLessThanOrEqual(MY_MAP_NAME_MAX);
      expect([...`내 ${t.name}`].length).toBeLessThanOrEqual(MY_MAP_NAME_MAX);
      expect(t.name + t.line).not.toMatch(/[A-Za-z]/);
      expect(t.name).not.toContain('.');
      expect(t.mix.reduce((a, [, s]) => a + s, 0)).toBeLessThanOrEqual(0.5);
    }
  });

  it('봇끼리 해 보면 끝나지 않는 판이 없고 길이도 알맞음 (앞으로 11주)', () => {
    for (let n = 0; n < 11; n++) {
      const t = new MapTrial(mapById(weekMap(week(n)).id), 4);
      while (!t.done) t.step();
      expect(t.stats.timeUps, week(n)).toBe(0);
      expect(['good', 'short'], week(n)).toContain(mapVerdict(t.stats).grade);
    }
  }, 30_000);

  it('그 주에 한 판은 보통 맵처럼 셈하고, 지난 주의 맵이나 베낀 맵은 내 맵 판', () => {
    const { id } = weekMap(weekKey(mid(3)));
    const { state } = play(id, 5);
    const now = chronicleEntry(state, [0], mid(3).toISOString());
    expect(ownGame(now)).toBe(false);
    expect(now.oil).toBeGreaterThan(0);
    const save = addGame(emptySave(), now);
    expect([save.games, save.oil]).toEqual([1, now.oil]);
    const late = chronicleEntry(state, [0], mid(5).toISOString());
    expect([ownGame(late), late.oil]).toEqual([true, 0]);
    expect(isWeekMap(weekMapCopy(id), mid(3))).toBe(false);
    expect(readMyMap(weekMapCopy(id))!.name).toBe(`내 ${readMyMap(id)!.name}`);
    expect(isWeekMap(MAPS[0].id, mid(3))).toBe(false);
    expect(isWeekMap(id, '엉뚱한 날짜')).toBe(false);
  });

  it('일요일 밤에 시작해 월요일에 끝난 판도 그 주 것, 남은 날 세기', () => {
    const sunday = new Date(2027, 0, 3, 23, 50);
    const { id } = weekMap(weekKey(sunday));
    expect(isWeekMap(id, new Date(2027, 0, 4, 0, 20))).toBe(true);
    expect(isWeekMap(id, new Date(2027, 0, 6, 12))).toBe(false);
    expect([weekDaysLeft(new Date(2026, 11, 28)), weekDaysLeft(sunday)]).toEqual([7, 1]);
  });

  it('대기방에 남은 지난 주의 맵은 새 맵으로, 내 맵에 넣어 둔 것은 그대로', () => {
    const now = mid(4);
    const old = weekMap(weekKey(mid(2))).id;
    const cur = weekMap(weekKey(now)).id;
    expect([wasWeekMap(old, now), wasWeekMap(cur, now)]).toEqual([true, false]);
    expect(freshWeekMap(old, now, [])).toBe(cur);
    expect(freshWeekMap(old, now, [old])).toBe(old);
    expect(freshWeekMap(MAPS[2].id, now, [])).toBe(MAPS[2].id);
    expect([mapLabel(cur, now), mapLabel(old, now)]).toEqual([`이번 주 · ${readMyMap(cur)!.name}`, readMyMap(old)!.name]);
    expect(mapChoices(now)).toEqual([...MAPS.map((m) => m.id), cur]);
  });

  it('지난 기록과 달리기는 이번 주의 맵 하나만 남김', () => {
    const run = (n: number) => {
      const { id } = weekMap(week(n));
      for (let seed = 1; ; seed++) {
        const g = play(id, seed);
        const r = runOf(g.config, g.actions, 0);
        if (r) return { id, r };
      }
    };
    const [a, b] = [run(0), run(1)];
    const first = addRun({ [MAPS[0].id]: { who: a.r.who, path: ['goal'] } }, a.id, a.r).log;
    const next = addRun(first, b.id, b.r).log;
    expect(Object.keys(next)).toEqual([MAPS[0].id, b.id]);
    expect(parseRuns(JSON.parse(JSON.stringify({ [b.id]: b.r })))).toEqual({ [b.id]: b.r });
    expect(parseRuns({ 'my.ring-woods.zzz.엉뚱': b.r })).toBeNull();
  });
});
