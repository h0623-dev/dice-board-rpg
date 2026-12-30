import { describe, expect, it } from 'vitest';
import {
  HABITS, MAPS, NEVER, STYLE_GAMES, STYLE_MIN_GAMES, addStyle, applyAction, botAction, chronicleEntry, createGame, emptySave, gameStyle, habitBotAction, isShadowName, legalActions, mySeat, nerveText, packReplay, parseOngoing, parseSave,
  parseShadow, parseStyleLog, replayConfig, resumeState, sampleConfig, seenGames, shadowBotAction, shadowGame, shadowOf, shadowRecord, styleOf,
  type Action, type BotHabit, type GameConfig, type GameState, type ShadowStyle,
} from '../src/rules';
import { BotTalk } from '../src/game/botTalk';
import { BOT_WORDS } from '../src/game/botWords';

const config = (k: number): GameConfig => ({ ...sampleConfig(500 + k, 4), map: MAPS[k % MAPS.length] });
function play(c: GameConfig, me: number, mine: (s: GameState) => Action): { end: GameState; actions: Action[] } {
  let s = createGame(c).state;
  const actions: Action[] = [];
  while (s.pending.kind !== 'over') {
    const a = s.pending.player === me ? mine(s) : botAction(s);
    actions.push(a);
    s = applyAction(s, a).state;
  }
  return { end: s, actions };
}
const at = (k: number) => `2026-12-${String(k + 1).padStart(2, '0')}T00:00:00.000Z`;
/** 이 버릇의 봇이 내 자리에서 둔 n판 */
const logOf = (n: number, mine: (s: GameState) => Action) =>
  Array.from({ length: n }, (_, k) => {
    const c = config(k);
    return gameStyle(c, play(c, k % 4, mine).actions, k % 4, at(k));
  }).reduce((log, g) => addStyle(log, g), undefined as ReturnType<typeof addStyle> | undefined)!;

describe('내 버릇', () => {
  it('여섯 버릇의 봇이 두면 그 버릇이라고 알아맞힘', () => {
    for (const habit of HABITS) {
      const s = styleOf(logOf(12, (x) => habitBotAction(x, habit)))!;
      expect(s.habit).toBe(habit);
      expect(s.close[0].rate).toBe(1);
      expect(s.close[1].rate).toBeLessThan(1);
      if (habit === 'runner') expect([s.fights, s.nerve]).toEqual([0, NEVER]);
      if (habit === 'brawler') expect(s.fights / s.chances).toBeGreaterThan(0.8);
    }
  }, 20_000);

  it('자동 진행·시간 넘김으로 둔 수는 세지 않고, 그런 판만 있으면 판 수에도 넣지 않음', () => {
    const c = config(3);
    const { actions } = play(c, 3, (s) => habitBotAction(s, 'brawler'));
    const none = gameStyle(c, actions, 3, at(0), () => true);
    expect([none.split, none.fights.length, none.cards.reduce((a, b) => a + b)]).toEqual([0, 0, 0]);
    expect(gameStyle(c, actions, 3, at(0)).split).toBeGreaterThan(0);
    expect(seenGames([none])).toHaveLength(0);
    expect(styleOf(Array.from({ length: 9 }, () => none))).toBeNull();
  });

  it('싸움을 거는 기준을 되찾음: 기준대로 두는 그림자의 판을 다시 보면 같은 데서 갈림', () => {
    for (const nerve of [-3, 2]) {
      const s = styleOf(logOf(14, (x) => shadowBotAction(x, { habit: 'plain', nerve })))!;
      const all = logOf(14, (x) => shadowBotAction(x, { habit: 'plain', nerve })).flatMap((g) => g.fights);
      expect(all.filter(([m, took]) => (took ? m < nerve : m > nerve))).toEqual([]);
      expect(all.filter(([m, took]) => Number(m >= s.nerve!) !== took).length).toBe(0);
    }
  }, 20_000);

  it('판이 모자라면 말하지 않고, 최근 판만 남기며, 같은 판은 한 번만 셈', () => {
    const log = logOf(STYLE_MIN_GAMES, (x) => habitBotAction(x, 'careful'));
    expect(styleOf(undefined)).toBeNull();
    expect(styleOf(log.slice(0, STYLE_MIN_GAMES - 1))).toBeNull();
    expect(addStyle(log, log[1])).toEqual(log);
    let long = log;
    for (let k = 0; k < 30; k++) long = addStyle(long, { ...log[0], at: `2027-01-${String(k + 1).padStart(2, '0')}` });
    expect(long).toHaveLength(STYLE_GAMES);
    expect(long[0].at).toBe('2027-01-30');
  });

  it('저장했다 읽어도 같고, 깨진 것은 버리며, 가득 차도 작음', () => {
    const log = logOf(6, (x) => habitBotAction(x, 'spoiler'));
    expect(parseSave(JSON.stringify({ ...emptySave(), style: log })).style).toEqual(log);
    expect(parseStyleLog([{ ...log[0], same: [1] }, { ...log[0], fights: [[1, 2]] }, null, log[1]])).toEqual([log[1]]);
    expect(parseStyleLog('엉뚱한 것')).toBeNull();
    expect(JSON.stringify(log).length / log.length).toBeLessThan(400);
  });
});

describe('내 그림자', () => {
  const styles: ShadowStyle[] = [...HABITS.map((habit: BotHabit) => ({ habit })), { habit: 'plain', nerve: -NEVER }, { habit: 'brawler', nerve: NEVER }, { habit: 'careful', nerve: -2 }];

  it('늘 할 수 있는 수만 두고, 같은 상태면 같은 수이며, 모든 맵에서 판이 끝남', () => {
    styles.forEach((style, i) => {
      for (let k = 0; k < 7; k++) {
        const g = shadowGame({ name: '아린', units: sampleConfig(60 + i, 4).players[k % 4].units }, style, 700 + i * 7 + k);
        let s = createGame(g.config).state;
        while (s.pending.kind !== 'over') {
          const mine = s.pending.player === g.shadow.seat;
          const a = mine ? shadowBotAction(s, g.shadow) : botAction(s);
          if (mine) {
            expect(legalActions(s).map((x) => JSON.stringify(x))).toContain(JSON.stringify(a));
            expect(shadowBotAction(structuredClone(s), g.shadow)).toEqual(a);
            if (a.type === 'attack' && a.target) expect(style.nerve).not.toBe(NEVER);
          }
          s = applyAction(s, a).state;
        }
      }
    });
  });

  it('나와 같은 편성으로 마주 앉고, 내 자리는 이름으로 가려냄', () => {
    const units = sampleConfig(9, 4).players[0].units;
    const g = shadowGame({ name: '아린', units }, { habit: 'careful', nerve: 1 }, 12);
    expect(g.humans).toEqual([0]);
    expect(g.config.players.map((p) => p.name)).toEqual(['아린', '아린의 그림자']);
    expect(g.config.players[1].units).toEqual(units);
    expect(isShadowName('아린')).toBe(false);
    const { end, actions } = play(g.config, 1, (s) => shadowBotAction(s, g.shadow));
    const e = chronicleEntry(end, [0], at(0), 600_000, false, []);
    const rec = packReplay(g.config, actions, e.at);
    expect(mySeat([e], rec)).toBe(0);
    expect(mySeat([], rec)).toBeNull();
    expect(shadowRecord([e])).toEqual({ games: 1, wins: e.rows.find((r) => r.human)!.rank === 1 ? 1 : 0 });
    expect(shadowRecord([{ ...e, online: true }]).games).toBe(0);
    // 한 판을 다시 보아도 같은 버릇
    expect(gameStyle(replayConfig(rec), rec.actions, 0, e.at)).toEqual(gameStyle(g.config, actions, 0, e.at));
  });

  it('하다 만 판을 이어도 그림자와 자동 진행 표시가 남음', () => {
    const g = shadowGame({ name: '아린', units: sampleConfig(9, 4).players[0].units }, { habit: 'brawler', nerve: -4 }, 12);
    const { actions } = play(g.config, 1, (s) => shadowBotAction(s, g.shadow));
    const saved = parseOngoing(JSON.stringify({ version: 1, record: packReplay(g.config, actions.slice(0, 8), at(0)), humans: [0], turnTime: null, lobby: false, shadow: g.shadow, auto: [2, 5, '셋'] }))!;
    expect(saved.shadow).toEqual({ seat: 1, habit: 'brawler', nerve: -4 });
    expect(saved.auto).toEqual([2, 5]);
    expect(resumeState(saved)).not.toBeNull();
    expect(parseShadow({ seat: 1, habit: '없는 버릇' })).toBeNull();
    expect(parseShadow({ seat: -1, habit: 'plain' })).toBeNull();
  });

  it('기준이 적으면 버릇대로 두고, 글은 한국어', () => {
    const s = styleOf(logOf(8, (x) => habitBotAction(x, 'trapper')))!;
    expect(shadowOf({ ...s, nerve: null })).toEqual({ habit: 'trapper' });
    expect(shadowOf({ ...s, nerve: -2 })).toEqual({ habit: 'trapper', nerve: -2 });
    const says = [null, NEVER, -NEVER, 0, -3, 2].map(nerveText);
    expect(new Set(says).size).toBe(6);
    for (const w of says) expect(w).not.toMatch(/[a-z]/i);
  });

  it('그림자는 그림자 군단의 말투로 말함', () => {
    const g = shadowGame({ name: '아린', units: sampleConfig(9, 4).players[0].units }, { habit: 'plain' }, 12);
    const s = createGame(g.config).state;
    const hi = new BotTalk(s, new Set([0]), () => 0, 'dark').hello(s)!;
    expect(hi.player).toBe(1);
    expect(BOT_WORDS.dark.hello).toContain(hi.say);
  });
});
