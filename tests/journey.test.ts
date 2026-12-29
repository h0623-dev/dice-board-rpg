import { describe, expect, it } from 'vitest';
import { CHESSMEN, JOURNEY, MAPS, achievements, addJourney, applyAction, botAction, clearedStages, createGame, emptySave, foeUnits, formationProblems, gameResult, gameSummary, goalTexts, goalValue, journeyConfig, journeyRoom, journeyStage, journeyStars, openStages, packReplay, parseJourney, parseOngoing, parseSave, replayToEnd, roomProblems, starCount, totalStars, validateMap, type Action, type JourneyStage, type UnitConfig } from '../src/rules';

const mine: UnitConfig[] = [{ members: [{ chessman: 'ivo', slot: 'attack' }, { chessman: 'bram', slot: 'defense' }, { chessman: 'oren', slot: 'intellect' }] }, { members: [{ chessman: 'finn', slot: 'attack' }] }];
const play = (stage: JourneyStage, seed: number) => {
  const { config } = journeyConfig(stage, { name: '나', units: mine }, seed);
  let s = createGame(config).state;
  const actions: Action[] = [];
  while (s.pending.kind !== 'over') {
    const a = botAction(s);
    actions.push(a);
    s = applyAction(s, a).state;
  }
  return { config, s, actions };
};

describe('원정길 구간 자료', () => {
  it('열두 구간의 id가 모두 다르고, 맵·상대·편성이 규칙에 맞음', () => {
    expect(JOURNEY).toHaveLength(12);
    expect(new Set(JOURNEY.map((x) => x.id)).size).toBe(12);
    expect(new Set(JOURNEY.map((x) => x.mapId))).toEqual(new Set(MAPS.map((m) => m.id)));
    for (const x of JOURNEY) {
      for (const f of x.foes) {
        expect(formationProblems(foeUnits(f), null), `${x.title} ${f.name}`).toEqual([]);
        for (const u of foeUnits(f)) for (const m of u.members) expect(CHESSMEN.some((c) => c.id === m.chessman)).toBe(true);
      }
      expect(validateMap(MAPS.find((m) => m.id === x.mapId)!)).toEqual([]);
      expect(x.goals[0].kind).not.toBe(x.goals[1].kind);
      expect(goalTexts(x)).toHaveLength(3);
    }
  });

  it('나는 0번 자리, 2:2 구간은 우리 편이 나와 같은 편', () => {
    for (const x of JOURNEY) {
      const { config, humans } = journeyConfig(x, { name: '나', units: mine }, 7);
      expect(humans).toEqual([0]);
      expect(config.players).toHaveLength(x.foes.length + 1);
      const allies = config.players.filter((p, i) => i > 0 && p.alliance === config.players[0].alliance).map((p) => p.name);
      expect(allies).toEqual(x.foes.filter((f) => f.ally).map((f) => f.name));
      if (allies.length) expect(journeyRoom(x).mode).toBe('2v2');
    }
    expect(roomProblems(journeyRoom(JOURNEY[0]), [])).toContain('플레이어가 2명 이상이어야 합니다');
  });
});

describe('원정길 별', () => {
  it('지면 별이 없고, 이기면 첫 별과 목표를 이룬 별 (모든 구간)', () => {
    let wins = 0;
    for (const x of JOURNEY) for (let seed = 1; seed <= (x.mapId === 'grand-march' ? 2 : 5); seed++) {
      const { config, s, actions } = play(x, seed);
      const stars = journeyStars(x, s, config, actions, 0);
      const rows = gameResult(s);
      const won = !s.forfeit && rows[0].alliance === rows.find((r) => r.player === 0)!.alliance;
      expect((stars & 1) === 1).toBe(won);
      if (!won) expect(stars).toBe(0);
      else wins++;
      const sum = gameSummary(config, actions)[0];
      expect(goalValue({ kind: 'cards', n: 0 }, s, config, actions, 0)).toBe(sum.cards);
      expect(goalValue({ kind: 'abilities', n: 0 }, s, config, actions, 0)).toBe(sum.abilities);
      expect(goalValue({ kind: 'turns', n: 0 }, s, config, actions, 0)).toBe(s.turn.number);
    }
    expect(wins).toBeGreaterThan(5);
  });

  it('쉬운 목표는 얻고 불가능한 목표는 얻지 못함, 끝나지 않은 판은 0', () => {
    const x = JOURNEY[0];
    let seed = 1;
    let game = play(x, seed);
    while (gameResult(game.s)[0].player !== 0) game = play(x, ++seed);
    const at = (goals: JourneyStage['goals']) => journeyStars({ ...x, goals }, game.s, game.config, game.actions, 0);
    expect(at([{ kind: 'turns', n: 999 }, { kind: 'cards', n: 99 }])).toBe(7);
    expect(at([{ kind: 'turns', n: 1 }, { kind: 'lead', n: 1 }])).toBe(5);
    expect(at([{ kind: 'battles', n: 0 }, { kind: 'abilities', n: 99 }])).toBe(3);
    expect(journeyStars(x, createGame(game.config).state, game.config, [], 0)).toBe(0);
  });

  it('별은 여러 판에 나누어 모이고, 이긴 판 중 가장 짧은 턴을 남김', () => {
    let log = addJourney(undefined, 'border-post', 0, 9);
    expect(log['border-post']).toEqual({ stars: 0, tries: 1 });
    log = addJourney(log, 'border-post', 3, 25);
    log = addJourney(log, 'border-post', 5, 18);
    log = addJourney(log, 'border-post', 0, 5);
    expect(log['border-post']).toEqual({ stars: 7, tries: 4, turns: 18 });
    expect(starCount(7)).toBe(3);
    expect(totalStars(log)).toBe(3);
  });

  it('이긴 구간 다음까지만 열리고, 모두 이기면 칭호 「원정 대장」', () => {
    expect(openStages(undefined)).toBe(1);
    expect(openStages(addJourney(undefined, JOURNEY[0].id, 0, 9))).toBe(1);
    expect(openStages(addJourney(undefined, JOURNEY[0].id, 1, 9))).toBe(2);
    const all = JOURNEY.reduce((log, x) => addJourney(log, x.id, 1, 9), {});
    expect(openStages(all)).toBe(12);
    expect(clearedStages(all)).toBe(12);
    const feat = achievements({ ...emptySave(), journey: all }, []).find((a) => a.id === 'trail-captain')!;
    expect([feat.name, feat.now, feat.goal]).toEqual(['원정 대장', 12, 12]);
  });
});

describe('원정길 기록 저장', () => {
  it('저장했다 읽어도 같고, 깨진 값은 버림', () => {
    const journey = addJourney(addJourney(undefined, 'border-post', 5, 18), 'courier-race', 0, 9);
    expect(parseSave(JSON.stringify({ ...emptySave(), journey })).journey).toEqual(journey);
    expect(parseSave(JSON.stringify(emptySave())).journey).toBeUndefined();
    expect(parseJourney({ 'border-post': { stars: 6, tries: 2, turns: 3 } })).toEqual({ 'border-post': { stars: 0, tries: 2 } });
    expect(parseJourney({ 'border-post': { stars: 255, tries: 1, turns: -1 }, nope: { stars: 7, tries: 1 }, 'broken-gate': 'x' })).toEqual({ 'border-post': { stars: 7, tries: 1 } });
    expect(parseJourney('x')).toBeNull();
    expect(journeyStage('nope')).toBeUndefined();
  });

  it('하다 만 판에 구간이 남고, 2:2·전투 없음 판도 기록에서 똑같이 다시 돌아감', () => {
    for (const id of ['courier-race', 'three-fires']) {
      const x = journeyStage(id)!;
      const { config, s, actions } = play(x, 3);
      const record = packReplay(config, actions, 'a');
      expect(replayToEnd(record)).toEqual(s);
      const back = parseOngoing(JSON.stringify({ version: 1, record, humans: [0], turnTime: null, lobby: false, journey: id }))!;
      expect(back.journey).toBe(id);
      expect(parseOngoing(JSON.stringify({ version: 1, record, humans: [0], turnTime: null, lobby: false, journey: 'nope' }))!.journey).toBeUndefined();
    }
  });
});
