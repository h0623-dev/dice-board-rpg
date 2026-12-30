import { describe, expect, it } from 'vitest';
import {
  CHESSMEN,
  MAPS,
  MAX_TEAMS,
  TEAM_RECENT,
  addTeamGame,
  autoFormation,
  dailyConfig,
  dayKey,
  emptySave,
  formationKey,
  formationProblems,
  myMapId,
  packReplay,
  parseSave,
  parseTeamLog,
  sortTeams,
  teamVerdict,
  teamsOf,
  unitsOfKey,
  withTeamGame,
  Rng,
  type ChronicleEntry,
  type GameConfig,
  type ReplaySave,
  type TeamLog,
  type UnitConfig,
} from '../src/rules';

const solo = (...ids: string[]): UnitConfig[] => ids.map((id) => ({ members: [{ chessman: id, slot: 'attack' }] }));
const [A, B, C] = CHESSMEN.map((c) => c.id);
const none: ReplaySave = { version: 1, items: [] };
/** 넷이 한 판에서 내 순위 */
const game = (at: string, rank: number, more: Partial<ChronicleEntry> = {}): ChronicleEntry => ({
  at,
  mapId: MAPS[0].id,
  mapName: MAPS[0].name,
  turns: 20,
  team: false,
  rows: [1, 2, 3, 4].map((r) => ({ name: r === rank ? '나' : `봇${r}`, human: r === rank, rank: r, side: r, distance: r - 1, battleWins: 0, gp: 0 })),
  oil: 0,
  chessmen: [A],
  ...more,
});
const day = (n: number) => new Date(Date.UTC(2026, 0, n, 3)).toISOString();

describe('편성 성적', () => {
  it('팀·자리 순서만 다른 편성은 같은 편성으로 모으고, 보통 이길 판 수를 사람 수로 셈한다', () => {
    let log: TeamLog = [];
    log = addTeamGame(log, solo(A, B), game(day(1), 1), true);
    log = addTeamGame(log, solo(B, A), game(day(2), 3), false);
    log = addTeamGame(log, solo(C), game(day(3), 2), false);
    // 2:2 팀전: 내 순위는 3위여도 우리 편이 이김
    const team = game(day(4), 3);
    team.rows.forEach((r) => (r.side = r.rank % 2));
    log = addTeamGame(log, solo(A, B), team, true);
    log = addTeamGame(log, solo(A, B), game(day(5), 1, { forfeit: true }), false);
    expect(log).toHaveLength(2);
    expect(log[0]).toEqual({ key: formationKey(solo(A, B)), games: 4, wins: 2, par: 1.25, recent: [[0, 0], [3, 1], [3, 0], [1, 1]], at: day(5) });
    expect(log[1]).toMatchObject({ games: 1, wins: 0, par: 0.25 });
  });

  it('열쇠에서 편성을 그대로 되살리고, 모르는 체스맨이나 틀린 모양은 버린다', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const units = autoFormation(new Rng(seed), null);
      const back = unitsOfKey(formationKey(units))!;
      expect(formationKey(back)).toBe(formationKey(units));
      expect(formationProblems(back, null)).toEqual([]);
    }
    for (const bad of ['', 'attack', 'attack:없는체스맨', `leg:${A}`, `attack:${A}:1`, `attack:${A}/attack:${A}`]) expect(unitsOfKey(bad)).toBeNull();
  });

  it('최근 순위는 여덟 판, 편성은 마흔 개까지. 넘치면 가장 적게 쓴 오래된 편성부터 지운다', () => {
    const ids = CHESSMEN.map((c) => c.id);
    const kinds = Array.from({ length: MAX_TEAMS + 5 }, (_, i) => solo(ids[i % 10], ids[10 + Math.floor(i / 10)]));
    let log: TeamLog = [];
    for (let i = 0; i < 12; i++) log = addTeamGame(log, kinds[0], game(day(1), 1), true);
    kinds.slice(1).forEach((k, i) => (log = addTeamGame(log, k, game(day(2 + i), 2), false)));
    expect(log).toHaveLength(MAX_TEAMS);
    expect(log.find((t) => t.key === formationKey(kinds[0]))).toMatchObject({ games: 12, wins: 12 });
    expect(log.find((t) => t.key === formationKey(kinds[0]))!.recent).toHaveLength(TEAM_RECENT);
    expect(log[0].key).toBe(formationKey(kinds.at(-1)!));
    expect(log.some((t) => t.key === formationKey(kinds[1]))).toBe(false);
  });

  it('잘 맞은 순서는 한 판 이긴 편성보다 여러 번 해서 많이 이긴 편성을 위로 올린다', () => {
    const t = (id: string, games: number, wins: number, at: string, par = games / 4) => ({ key: formationKey(solo(id)), games, wins, par, recent: [], at });
    const log = [t(A, 1, 1, day(9)), t(B, 14, 6, day(5)), t(C, 20, 2, day(7))];
    expect(sortTeams(log, 'best').map((x) => x.games)).toEqual([14, 1, 20]);
    expect(sortTeams(log, 'most').map((x) => x.games)).toEqual([20, 14, 1]);
    expect(sortTeams(log, 'last').map((x) => x.games)).toEqual([1, 20, 14]);
    expect(log.map(teamVerdict)).toEqual(['few', 'good', 'bad']);
    // 한두 판 차이는 우연일 수 있어 보통으로 봄
    expect([t(A, 14, 5, day(1)), t(A, 9, 1, day(1))].map(teamVerdict)).toEqual(['even', 'even']);
    // 둘이 하는 판에서 반을 이기면 잘 맞는 것이 아니라 보통
    expect(teamVerdict(t(A, 10, 5, day(1), 5))).toBe('even');
  });

  it('저장했다 읽어도 그대로이고, 깨진 줄은 버린다', () => {
    let save = emptySave();
    expect('teams' in parseSave(JSON.stringify(save))).toBe(false);
    save = withTeamGame(save, none, solo(A, B), game(day(1), 1));
    save = withTeamGame(save, none, solo(C), game(day(2), 4));
    expect(parseSave(JSON.stringify(save)).teams).toEqual(save.teams);
    const good = save.teams![0];
    expect(parseTeamLog([good, good, { ...good, key: '엉뚱' }, { ...good, key: formationKey(solo(B)), games: 2, wins: 9, par: 7, recent: [[9, 1], [2, 0], '?'] }, null])).toEqual([
      good,
      { key: formationKey(solo(B)), games: 2, wins: 2, par: 0, recent: [[2, 0]], at: good.at },
    ]);
  });

  it('예전 기록은 남아 있는 다시보기에서 한 번만 세고, 오늘의 도전과 내 맵 판은 뺀다', () => {
    const now = new Date(2026, 11, 20, 12);
    const at = (h: number) => new Date(now.getTime() + h * 3_600_000).toISOString();
    const daily = dailyConfig(dayKey(now), '나').config;
    const config: GameConfig = { ...daily, seed: 12345, players: daily.players.map((p, i) => (i ? p : { ...p, units: solo(A, B) })) };
    const named = (e: ChronicleEntry): ChronicleEntry => ({ ...e, rows: e.rows.map((r) => (r.human ? { ...r, name: '나' } : r)) });
    const entries = [named(game(at(3), 1)), named(game(at(2), 2)), named(game(at(1), 1))];
    const replays: ReplaySave = { version: 1, items: [packReplay(config, [], at(3)), packReplay(daily, [], at(2)), packReplay(config, [], at(1))] };
    const old = { ...emptySave(), entries };
    expect(teamsOf(old, replays)).toMatchObject([{ key: formationKey(solo(A, B)), games: 2, wins: 2, par: 0.5, at: at(3) }]);
    const next = withTeamGame(old, replays, solo(A, B), named(game(at(4), 4)));
    expect(next.teams).toMatchObject([{ games: 3, wins: 2, recent: [[4, 0], [1, 1], [1, 1]] }]);
    // 한 번 적은 뒤에는 다시보기를 또 세지 않음
    expect(teamsOf(next, replays)).toBe(next.teams);
    const mine = withTeamGame(next, replays, solo(C), named(game(at(5), 1, { mapId: myMapId(MAPS[0], {}, '내 맵') })));
    expect(mine.teams).toEqual(next.teams);
  });
});
