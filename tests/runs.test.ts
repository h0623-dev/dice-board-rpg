import { describe, expect, it } from 'vitest';
import { ghostLabel } from '../src/game/ghost';
import {
  MAPS,
  ROUND_LIMIT,
  addGame,
  addReplay,
  addRun,
  applyAction,
  bestRun,
  botAction,
  chronicleEntry,
  createGame,
  currentPlayer,
  emptyReplays,
  emptySave,
  packReplay,
  parseRuns,
  parseSave,
  playerDistance,
  runLead,
  runOf,
  runTile,
  sampleConfig,
  turnsDone,
  type Action,
  type GameConfig,
  type GameState,
} from '../src/rules';

const play = (config: GameConfig) => {
  let s = createGame(config).state;
  const actions: Action[] = [];
  const states: GameState[] = [s];
  while (s.pending.kind !== 'over') {
    const a = botAction(s);
    actions.push(a);
    s = applyAction(s, a).state;
    states.push(s);
  }
  return { end: s, actions, states };
};
const games = Array.from({ length: 12 }, (_, i) => {
  const config = { ...sampleConfig(i + 1, 3), map: MAPS[i % MAPS.length] };
  return { config, ...play(config) };
});
const won = games.filter((g) => g.end.winner !== null);

describe('지난 기록과 달리기', () => {
  it('끝난 차례 수: 상태만 보고 센 값이 실제로 차례가 넘어간 횟수와 같음', () => {
    for (const { config, states } of games.slice(0, 5))
      for (let me = 0; me < config.players.length; me++) {
        let done = 0;
        for (let i = 1; i < states.length; i++) {
          if (states[i].turn.number !== states[i - 1].turn.number && currentPlayer(states[i - 1]) === me) done++;
          if (!states[i].forfeit) expect(turnsDone(states[i], me)).toBe(done);
        }
      }
  });

  it('도착한 사람만 발자취가 남고, 마지막은 도착 칸, 길이는 내 차례 수', () => {
    expect(won.length).toBeGreaterThan(6);
    for (const { config, actions, end } of won)
      for (let me = 0; me < config.players.length; me++) {
        const run = runOf(config, actions, me);
        if (me !== end.winner) {
          expect(run).toBeNull();
          continue;
        }
        const goals = config.map.tiles.filter((t) => t.kind === 'goal').map((t) => t.id);
        expect(goals).toContain(run!.path.at(-1));
        expect(run!.path.length).toBe(turnsDone(end, me) + (currentPlayer(end) === me ? 1 : 0));
        expect(run!.path.length).toBeLessThanOrEqual(ROUND_LIMIT);
        expect(config.players[me].units.flatMap((u) => u.members.map((m) => m.chessman))).toContain(run!.who);
        // 도착한 말이 정말 그 칸에 있었음
        run!.path.slice(0, -1).forEach((tile, k) => {
          const s = games.find((g) => g.actions === actions)!.states.find((x) => turnsDone(x, me) === k + 1)!;
          expect(s.units.filter((u) => u.owner === me).map((u) => u.tile)).toContain(tile);
        });
      }
  });

  it('끝나지 않은 판은 null', () => {
    const { config, actions, end } = won[0];
    expect(runOf(config, actions.slice(0, -1), end.winner!)).toBeNull();
  });

  it('같은 판을 똑같이 달리면 내 차례가 끝날 때마다 나란함', () => {
    const { config, actions, states, end } = won[0];
    const me = end.winner!;
    const run = runOf(config, actions, me)!;
    expect(runTile(run, 0)).toBeNull();
    let level = 0;
    for (let k = 1; k < run.path.length; k++) {
      const s = states.find((x) => turnsDone(x, me) === k)!;
      const at = runTile(run, k)!;
      expect(at.arrived).toBe(false);
      expect(runLead(s, me, at.tile)).toBeLessThanOrEqual(0);
      if (runLead(s, me, at.tile) === 0) level++;
    }
    expect(level).toBeGreaterThan(0);
    expect(runTile(run, run.path.length)).toEqual({ tile: run.path.at(-1), arrived: true });
    expect(runTile(run, 99)!.arrived).toBe(true);
    expect(runLead(states[0], me, run.path.at(-1)!)).toBe(playerDistance(states[0], me));
  });

  it('더 적은 차례일 때만 바뀜', () => {
    const run = (n: number) => ({ who: 'ivo', path: Array.from({ length: n }, () => 'x') });
    const a = addRun(undefined, 'm', run(9));
    expect(a).toMatchObject({ best: true, saved: null });
    expect(addRun(a.log, 'm', run(9))).toMatchObject({ best: false, log: a.log });
    expect(addRun(a.log, 'm', run(12)).log.m.path).toHaveLength(9);
    expect(addRun(a.log, 'm', run(7))).toMatchObject({ best: true, saved: 2 });
    expect(addRun(a.log, 'other', run(20))).toMatchObject({ best: true, saved: null });
  });

  it('저장하고 다시 읽어도 그대로, 틀린 것은 버림', () => {
    const { config, actions, end } = won[0];
    const run = runOf(config, actions, end.winner!)!;
    const id = config.map.id;
    const save = { ...emptySave(), runs: { [id]: run } };
    expect(parseSave(JSON.stringify(save)).runs).toEqual({ [id]: run });
    expect(parseSave(JSON.stringify(emptySave())).runs).toBeUndefined();
    for (const bad of [null, 3, {}, { [id]: null }, { [id]: { who: run.who, path: [] } }, { [id]: { who: '없음', path: run.path } }, { [id]: { who: run.who, path: ['없는 칸', run.path.at(-1)] } }, { [id]: { who: run.who, path: [config.map.start] } }, { 없는맵: run }]) expect(parseRuns(bad)).toBeNull();
  });

  it('저장된 기록이 없으면 남아 있는 다시보기에서 찾음 (내가 1위로 도착한 판만)', () => {
    let save = emptySave();
    let replays = emptyReplays();
    const g = won[0];
    const me = g.end.winner!;
    const at = '2026-12-20T00:00:00.000Z';
    replays = addReplay(replays, packReplay(g.config, g.actions, at));
    expect(bestRun(save, replays, g.config.map.id)).toBeNull();
    save = addGame(save, chronicleEntry(g.end, [me], at));
    expect(bestRun(save, replays, g.config.map.id)).toEqual(runOf(g.config, g.actions, me));
    const lost = addGame(emptySave(), chronicleEntry(g.end, [(me + 1) % 3], at));
    expect(bestRun(lost, replays, g.config.map.id)).toBeNull();
    const kept = { who: 'ivo', path: ['x'] };
    expect(bestRun({ ...save, runs: { [g.config.map.id]: kept } }, replays, g.config.map.id)).toBe(kept);
  });

  it('머리 위 글', () => {
    expect([ghostLabel(3, false), ghostLabel(-2, false), ghostLabel(0, false), ghostLabel(5, true)]).toEqual(['지난 기록 · 3칸 앞', '지난 기록 · 2칸 뒤', '지난 기록 · 나란히', '지난 기록 · 도착']);
  });
});
