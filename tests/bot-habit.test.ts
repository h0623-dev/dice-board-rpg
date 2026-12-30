import { describe, expect, it } from 'vitest';
import {
  BOT_LEVELS, BOT_LEVEL_NAMES, CHESSMEN, HABIT_NAMES, HABIT_NOTES, MAPS, applyAction, autoFormation, botAction, botActionFor, chessman, createGame, habitBotAction, habitFor, habitOf, habitOfUnits, legalActions,
  parseLobbyState, sampleConfig, unitById, unitDistance, Rng, SEAT_NAMES, DEFAULT_ROOM, type Action, type BotHabit, type GameConfig, type GameState,
} from '../src/rules';
import { voiceOf } from '../src/game/botWords';

const HABITS = Object.keys(HABIT_NAMES) as BotHabit[];
const config = (seed: number, map = MAPS[seed % MAPS.length]): GameConfig => {
  const rng = new Rng(seed);
  return { ...sampleConfig(seed, 4), map, players: SEAT_NAMES.slice(0, 4).map((name, i) => ({ name, alliance: seed % 5 === 0 ? i % 2 : i, units: autoFormation(rng, null) })) };
};
/** 한 자리만 이 버릇, 나머지는 보통 봇 */
function play(c: GameConfig, seat: number, habit: BotHabit, see?: (s: GameState, a: Action) => void): GameState {
  let s = createGame(c).state;
  for (let i = 0; i < 6000 && s.pending.kind !== 'over'; i++) {
    const a = s.pending.player === seat ? habitBotAction(s, habit) : botAction(s);
    if (s.pending.player === seat) see?.(s, a);
    s = applyAction(s, a).state;
  }
  return s;
}
const key = (a: Action) => JSON.stringify(a);

describe('봇의 버릇', () => {
  it('늘 할 수 있는 수만 두고, 같은 상태면 같은 수이며, 판이 끝남', () => {
    for (const habit of HABITS) {
      for (let seed = 1; seed <= 7; seed++) {
        const end = play(config(seed), seed % 4, habit, (s, a) => {
          expect(legalActions(s).map(key)).toContain(key(a));
          expect(habitBotAction(structuredClone(s), habit)).toEqual(a);
          // 주사위를 엿보지 않음: 앞으로 나올 난수가 달라도 같은 수
          expect(habitBotAction({ ...s, rng: s.rng ^ 0x5a5a5a }, habit)).toEqual(a);
        });
        expect(end.pending.kind).toBe('over');
      }
    }
  });

  it('정석파는 보통 봇과 한 수도 다르지 않음', () => {
    for (let seed = 1; seed <= 8; seed++) play(config(seed), 0, 'plain', (s, a) => expect(a).toEqual(botAction(s)));
  });

  it('버릇마다 두는 법이 정말 다름', () => {
    const n = {} as Record<BotHabit, { fights: number; front: number; traps: number }>;
    for (const habit of HABITS) {
      const c = (n[habit] = { fights: 0, front: 0, traps: 0 });
      for (let seed = 1; seed <= 28; seed++) {
        play(sampleConfigOn(seed), seed % 4, habit, (s, a) => {
          const foes = s.units.filter((u) => u.owner !== seed % 4);
          if (a.type === 'attack' && a.target) {
            c.fights += 1;
            c.front += Number(unitDistance(s, unitById(s, a.target.id)) === Math.min(...foes.map((u) => unitDistance(s, u))));
          }
          if (a.type === 'item' && (a.item === 'trap-bomb' || a.item.startsWith('summon'))) c.traps += 1;
        });
      }
    }
    expect(n.brawler.fights).toBeGreaterThan(n.plain.fights * 1.2);
    expect(n.careful.fights).toBeLessThan(n.plain.fights * 0.8);
    expect(n.runner.fights).toBeLessThan(n.careful.fights);
    expect(n.trapper.traps).toBeGreaterThan(n.plain.traps * 2);
    // 훼방꾼이 고른 싸움은 모두 맨 앞 상대
    expect(n.spoiler.fights).toBeGreaterThan(0);
    expect(n.spoiler.front).toBe(n.spoiler.fights);
    expect(n.plain.front).toBeLessThan(n.plain.fights);
    // 여섯 버릇으로 168판이라 바쁜 컴퓨터에서는 5초를 넘기도 함
  }, 20_000);

  it('훼방꾼은 연막을 서둘러 뿌림: 상대 게이지가 25만 되어도 (보통 봇은 50부터)', () => {
    const start = createGame(sampleConfigOn(1)).state;
    if (start.pending.kind !== 'turn') throw new Error('차례 시작이 아님');
    const me = start.pending.player;
    const at = (gauge: number): GameState => ({
      ...start,
      players: start.players.map((p, i) => (i === me ? { ...p, hand: ['disrupt-25'] } : p)),
      units: start.units.map((u) => ({ ...u, members: u.members.map((m) => ({ ...m, gauge: u.owner === me ? 0 : gauge })) })),
    });
    const smoke = (a: Action) => a.type === 'item' && a.item === 'disrupt-25';
    expect([0, 24, 25, 49, 50].map((g) => smoke(habitBotAction(at(g), 'spoiler')))).toEqual([false, false, true, true, true]);
    expect([0, 24, 25, 49, 50].map((g) => smoke(botAction(at(g))))).toEqual([false, false, false, false, true]);
  });

  it('버릇은 대표 체스맨의 기사단을 따르고, 말투와 같은 갈래', () => {
    const pairs = new Map<string, string>();
    for (const c of CHESSMEN) {
      const h = habitOf(c);
      expect(pairs.get(h) ?? voiceOf(c)).toBe(voiceOf(c));
      pairs.set(h, voiceOf(c));
    }
    expect(new Set(pairs.values()).size).toBe(HABITS.length);
    expect(habitOf(chessman('bardos'))).toBe('spoiler');
    for (let seed = 1; seed <= 12; seed++) {
      const c = config(seed);
      const s = createGame(c).state;
      c.players.forEach((p, i) => expect(habitFor(s, i)).toBe(habitOfUnits(p.units)));
    }
    expect(habitOfUnits([])).toBe('plain');
  });

  it('봇 실력으로 고르고, 대기방에 저장됨. 이름은 한국어', () => {
    expect(BOT_LEVELS).toContain('habit');
    const s = createGame(config(3)).state;
    expect(botActionFor('habit')(s)).toEqual(habitBotAction(s));
    expect(botActionFor('normal')).toBe(botAction);
    const seats = SEAT_NAMES.map((name) => ({ kind: 'bot', name, units: [], side: 0 }));
    expect(parseLobbyState(JSON.stringify({ room: { ...DEFAULT_ROOM, botLevel: 'habit' }, seats }), 1)!.room.botLevel).toBe('habit');
    expect(parseLobbyState(JSON.stringify({ room: { ...DEFAULT_ROOM, botLevel: '없는 것' }, seats }), 1)!.room.botLevel).toBeUndefined();
    for (const w of [BOT_LEVEL_NAMES.habit, ...Object.values(HABIT_NAMES), ...Object.values(HABIT_NOTES)]) expect(w).not.toMatch(/[a-z]/i);
  });
});

/** 말이 여럿이고 고르게 섞인 견본 편성 */
function sampleConfigOn(seed: number): GameConfig {
  return { ...sampleConfig(seed, 4), map: MAPS[seed % MAPS.length] };
}
