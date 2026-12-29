import { describe, expect, it } from 'vitest';
import { OUTLOOK_NOW, OUTLOOK_PASSES, OUTLOOK_POINTS, Outlook, applyAction, botAction, createGame, mapById, outlookPercent, outlookPoints, outlookStates, outlookWins, playerDistance, sampleConfig, type Action, type GameConfig } from '../src/rules';

function play(config: GameConfig) {
  let s = createGame(config).state;
  const actions: Action[] = [];
  while (s.pending.kind !== 'over') {
    const a = botAction(s);
    actions.push(a);
    s = applyAction(s, a).state;
  }
  return { actions, end: s };
}
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);

describe('판세 보기', () => {
  const config = { ...sampleConfig(3), map: mapById('crimson-arena') };
  const { actions, end } = play(config);
  const points = outlookPoints(config, actions);
  const states = outlookStates(config, actions, points.map((p) => p.at));

  it('장면마다 그때까지 둔 상태와 같고, 마지막은 끝난 판', () => {
    points.forEach(({ at: n }, i) => {
      let s = createGame(config).state;
      for (const a of actions.slice(0, n)) s = applyAction(s, a).state;
      expect(states[i]).toEqual(s);
    });
    expect(states.at(-1)).toEqual(end);
  });

  it('셈할 장면: 처음과 지금은 늘 있고, 긴 판도 열셋까지 차례대로 고르게', () => {
    for (const map of ['crimson-arena', 'grand-march']) {
      const c = { ...sampleConfig(8), map: mapById(map) };
      const g = play(c);
      for (const n of [0, 1, 7, 30, g.actions.length]) {
        const got = outlookPoints(c, g.actions.slice(0, n));
        expect(got.length).toBeLessThanOrEqual(OUTLOOK_POINTS);
        expect(got[0]).toEqual({ turn: 1, at: 0 });
        expect(got.at(-1)!.at).toBe(Math.min(n, g.actions.length));
        got.slice(1).forEach((p, i) => {
          expect(p.at).toBeGreaterThan(got[i].at);
          expect(p.turn).toBeGreaterThanOrEqual(got[i].turn);
        });
      }
    }
  });

  it('끝난 판은 이긴 사람만 100%, 도중에는 한 판에 한 사람만 이김', () => {
    expect(outlookWins(end, null, 10)).toEqual(end.players.map((p) => (p.id === end.ranking![0] ? 10 : 0)));
    const w = outlookWins(states[2], null, 20);
    expect(sum(w)).toBeLessThanOrEqual(20);
    expect(sum(w)).toBeGreaterThan(10);
  });

  it('상대 손패가 무엇이든 결과가 같음 (드러나지 않음), 내 손패는 셈에 들어감', () => {
    const s = states[1];
    const swap = (who: number) => ({ ...s, players: s.players.map((p) => (p.id === who ? { ...p, hand: p.hand.map(() => 'feather-leap' as const) } : p)) });
    expect(s.players[1].hand.length).toBeGreaterThan(0);
    expect(outlookWins(swap(1), 0, 30)).toEqual(outlookWins(s, 0, 30));
    // 앞으로 나올 주사위(판의 난수)도 새지 않음
    expect(outlookWins({ ...s, rng: 12345 }, 0, 30)).toEqual(outlookWins(s, 0, 30));
    const me = s.players[0];
    if (me.hand.length) expect(outlookWins(swap(0), 0, 40)[0]).toBeGreaterThanOrEqual(outlookWins({ ...s, players: s.players.map((p) => (p.id ? p : { ...p, hand: [] })) }, 0, 40)[0]);
  });

  it('도착이 눈앞인 사람의 확률이 가장 높음', () => {
    const late = states[states.length - 2];
    const near = [...late.players].sort((a, b) => playerDistance(late, a.id) - playerDistance(late, b.id))[0];
    if (playerDistance(late, near.id) <= 8) {
      const w = outlookWins(late, null, 60);
      expect(w[near.id]).toBe(Math.max(...w));
    }
  });

  it('팀전은 같은 편이 함께 이김', () => {
    const c = { ...sampleConfig(5), map: mapById('crimson-arena') };
    const team = { ...c, players: c.players.map((p, i) => ({ ...p, alliance: i % 2 })) };
    const w = outlookWins(createGame(team).state, null, 20);
    expect([w[0], w[1]]).toEqual([w[2], w[3]]);
    expect(w[0] + w[1]).toBeLessThanOrEqual(20);
  });

  it('일감: 지금 장면이 먼저, 장면마다 정한 만큼 겹치지 않게, 나눠 재도 한 번에 잰 것과 같음', () => {
    const o = new Outlook(3, 4);
    const seen = [new Set<number>(), new Set<number>(), new Set<number>()];
    const jobs = [];
    for (let j = o.take(); j; j = o.take()) jobs.push(j);
    expect(jobs[0].point).toBe(2);
    expect(sum(jobs.slice(0, 5).map((j) => j.point))).toBe(10);
    expect(o.rates(2)).toBeNull();
    for (const j of jobs) {
      for (let k = j.from; k < j.from + j.games; k++) {
        expect(seen[j.point].has(k)).toBe(false);
        seen[j.point].add(k);
      }
    }
    expect(seen.map((s) => s.size)).toEqual([OUTLOOK_PASSES.at(-1), OUTLOOK_PASSES.at(-1), OUTLOOK_NOW]);
    const one = new Outlook(1, 4);
    for (let j = one.take(); j && j.from < 48; j = one.take()) one.put(j, outlookWins(states[3], null, j.games, j.from));
    expect(one.rates(0)!.map((r) => Math.round(r * 48))).toEqual(outlookWins(states[3], null, 48));
  });

  it('가장 크게 움직인 곳은 다 잰 뒤에만, 20% 넘게 오른 때만', () => {
    const run = (rates: number[][], until?: number) => {
      const o = new Outlook(rates.length, rates[0].length);
      expect(o.swing()).toBeNull();
      for (let j = o.take(); j; j = o.take()) o.put(j, rates[j.point].map((r) => r * j!.games));
      expect(o.progress).toBe(1);
      return o.swing(until);
    };
    expect(run([[0.5, 0.5], [0.6, 0.4], [0.2, 0.8]])).toMatchObject({ point: 2, player: 1 });
    expect(run([[0.5, 0.5], [0.6, 0.4], [0.5, 0.5]])).toBeNull();
    // 끝난 판은 마지막에 100%가 되는 것은 빼고
    expect(run([[0.5, 0.5], [0.6, 0.4], [0, 1]], 1)).toBeNull();
  });

  it('적는 말: 돌려 본 것이라 0%·100%라고 하지 않음, 끝난 판은 1위만', () => {
    expect([0, 0.004, 0.25, 0.999, 1].map((r) => outlookPercent(r))).toEqual(['1% 미만', '1% 미만', '25%', '99% 넘음', '99% 넘음']);
    expect([outlookPercent(1, true), outlookPercent(0, true)]).toEqual(['1위', '-']);
  });
});
