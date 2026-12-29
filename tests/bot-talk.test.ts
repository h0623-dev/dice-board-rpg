import { describe, expect, it } from 'vitest';
import { BotTalk, NEAR, cues, lastCue } from '../src/game/botTalk';
import { BOT_WORDS, voiceOf, type Mood, type Voice } from '../src/game/botWords';
import type { RecapStep } from '../src/game/recap';
import { CHESSMEN, Rng, applyAction, botAction, chessman, createGame, gameResult, playerDistance, sampleConfig, type GameState } from '../src/rules';

const run = (seed: number, players: number, see: (steps: RecapStep[], s: GameState) => void) => {
  const start = createGame(sampleConfig(seed, players)).state;
  let s = start;
  const steps: RecapStep[] = [];
  while (s.pending.kind !== 'over') {
    const action = botAction(s);
    const r = applyAction(s, action);
    steps.push({ before: s, action, after: r.state, events: r.events });
    s = r.state;
    see(steps, s);
  }
  return { start, end: s };
};

describe('봇의 말', () => {
  it('성격 여섯 × 상황 열둘, 저마다 두 개 넘게, 한국어로 24자 안', () => {
    const moods = Object.keys(BOT_WORDS.bold) as Mood[];
    expect(moods).toHaveLength(12);
    for (const [voice, words] of Object.entries(BOT_WORDS)) {
      expect(Object.keys(words)).toEqual(moods);
      const all = Object.values(words).flat();
      expect(new Set(all).size, voice).toBe(all.length);
      for (const list of Object.values(words)) expect(list.length).toBeGreaterThanOrEqual(2);
      for (const w of all) {
        expect(w.length, w).toBeLessThanOrEqual(24);
        expect(w).not.toMatch(/[A-Za-z]/);
      }
    }
  });

  it('체스맨마다 성격: 속성, 기본형은 풋내기, 그림자 군단은 음산하게', () => {
    const of = (id: string): Voice => voiceOf(chessman(id));
    expect([of('ivo'), of('oren'), of('bram'), of('finn'), of('trainee-mage'), of('bardos'), of('soot-hound')]).toEqual(['bold', 'calm', 'firm', 'quick', 'green', 'dark', 'dark']);
    for (const c of CHESSMEN) expect(BOT_WORDS[voiceOf(c)]).toBeDefined();
  });
});

describe('말하는 때', () => {
  it('사람 자리는 말하지 않고, 싸움·감옥·도착이 상황과 맞음', () => {
    const seen = new Set<Mood>();
    const humans = new Set([0]);
    for (let seed = 1; seed <= 14; seed++)
      run(seed, 4, (steps) => {
        const { before, after, events } = steps.at(-1)!;
        for (const c of cues(steps, humans)) {
          seen.add(c.mood);
          expect(c.player).not.toBe(0);
          const results = events.filter((e) => e.type === 'battle-result');
          const winner = results.flatMap((e) => after.units.filter((u) => u.id === e.unit).map((u) => u.owner));
          if (c.mood === 'beatYou') expect(winner).toContain(c.player);
          if (c.mood === 'lostYou') expect(winner).toContain(0);
          if (c.mood === 'beat' || c.mood === 'lost' || c.mood === 'beatYou') expect(results.length).toBeGreaterThan(0);
          if (c.mood === 'jail') expect(after.units.some((u) => u.owner === c.player && u.jail > 0)).toBe(true);
          if (c.mood === 'near') expect(playerDistance(after, c.player)).toBeLessThanOrEqual(NEAR);
          if (c.mood === 'youNear') {
            expect(playerDistance(after, 0)).toBeLessThanOrEqual(NEAR);
            expect(playerDistance(before, 0)).toBeGreaterThan(NEAR);
          }
        }
      });
    for (const m of ['beatYou', 'lostYou', 'beat', 'lost', 'home', 'jail', 'near', 'youNear', 'lucky'] as Mood[]) expect(seen.has(m), m).toBe(true);
  });

  it('너무 자주 말하지 않음: 두 차례에 한 번을 넘지 않고, 한 판에 몇 마디는 함', () => {
    let [talks, turns] = [0, 0];
    for (let seed = 1; seed <= 14; seed++) {
      const rng = new Rng(seed);
      const first = createGame(sampleConfig(seed, 4)).state;
      const talk = new BotTalk(first, new Set([0]), () => rng.next());
      expect(talk.hello(first)!.player).not.toBe(0);
      const at: number[] = [];
      const { end } = run(seed, 4, (steps, s) => {
        const w = talk.hear(steps);
        if (!w) return;
        expect(w.player).not.toBe(0);
        at.push(s.turn.number);
      });
      expect(new Set(at).size).toBe(at.length);
      talks += at.length;
      turns += end.turn.number;
    }
    expect(talks / 14).toBeGreaterThan(3);
    expect(talks / turns).toBeLessThan(0.4);
  });

  it('판이 끝나면 이긴 봇이, 사람이 이겼으면 가장 앞선 봇이 말함', () => {
    let [bot, me] = [0, 0];
    for (let seed = 1; seed <= 16; seed++) {
      const { end } = run(seed, 3, () => undefined);
      const c = lastCue(end, new Set([0]));
      if (end.forfeit) {
        expect(c).toBeNull();
        continue;
      }
      const rows = gameResult(end);
      if (rows[0].player === 0) {
        expect(c).toMatchObject({ player: rows[1].player, mood: 'youWin' });
        me++;
      } else {
        expect(c).toMatchObject({ player: rows[0].player, mood: 'win' });
        bot++;
      }
      expect(lastCue(end, new Set([0, 1, 2]))).toBeNull();
    }
    expect(bot).toBeGreaterThan(0);
    expect(me).toBeGreaterThan(0);
  });
});
