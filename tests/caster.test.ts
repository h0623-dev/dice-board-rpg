import { describe, expect, it } from 'vitest';
import { MAPS, applyAction, botAction, chessman, createGame, playerDistance, sampleConfig, type GameState } from '../src/rules';
import { CLOSE, Caster, UPSET, clashOdds, percent, standing, type Call } from '../src/game/caster';
import { RECAP_KEEP, fightsIn, type RecapStep } from '../src/game/recap';
import { personalName } from '../src/game/theme';

const nick = (id: string) => personalName(chessman(id).name);

function listen(seed: number, team = false): { calls: { call: Call; step: RecapStep; steps: RecapStep[] }[]; clashes: Call[]; turns: number; end: GameState } {
  const n = team ? 4 : 2 + (seed % 3);
  const base = { ...sampleConfig(seed, n), map: MAPS[seed % MAPS.length] };
  const config = team ? { ...base, players: base.players.map((p, i) => ({ ...p, alliance: i % 2 })) } : base;
  let s = createGame(config).state;
  const c = new Caster(nick);
  c.opening(s);
  let steps: RecapStep[] = [];
  const calls = [];
  const clashes = [];
  while (s.pending.kind !== 'over') {
    const action = botAction(s);
    const r = applyAction(s, action);
    const step = { before: s, action, after: r.state, events: r.events };
    for (const e of r.events) {
      const k = c.clash(step, e);
      if (k) clashes.push(k);
    }
    steps = [...steps.slice(1 - RECAP_KEEP), step];
    const call = c.hear(steps);
    if (call) calls.push({ call, step, steps });
    s = r.state;
  }
  return { calls, clashes, turns: s.turn.number, end: s };
}

const games = Array.from({ length: 60 }, (_, i) => listen(i + 1, i % 5 === 4));

describe('중계', () => {
  it('판마다 할 말이 있고, 너무 잦지 않고, 같은 줄이 이어지지 않으며 한국어만 쓴다', () => {
    for (const g of games) {
      expect(g.calls.length).toBeGreaterThan(g.turns / 8);
      expect(g.calls.length).toBeLessThan(g.turns * 1.5 + 3);
      const says = [...g.calls.map((x) => x.call.say), ...g.clashes.map((x) => x.say)];
      for (const say of says) {
        expect(say).not.toMatch(/[A-Za-z]|undefined|NaN|\(|\)|  /);
        expect([...say].length, say).toBeLessThanOrEqual(62);
      }
      for (const x of g.clashes) expect([...x.say].length, x.say).toBeLessThanOrEqual(46);
      g.calls.forEach((x, i) => i && expect(x.call.say).not.toBe(g.calls[i - 1].call.say));
    }
  });

  it('선두 · 남은 칸 · 확률은 판과 같다', () => {
    let [leads, near, upsets, clashes, cards] = [0, 0, 0, 0, 0];
    for (const g of games) {
      clashes += g.clashes.length;
      for (const { call, step, steps } of g.calls) {
        const { after } = step;
        const left = /까지 (\d+)칸/.exec(call.say);
        if (/선두가|앞으로 나섭|앞서 나갑/.test(call.say)) {
          const [a, b] = standing(after);
          expect(Number(left![1])).toBe(a.left);
          expect(a.left).toBeLessThan(b.left);
          expect(call.player).toBe(a.player);
          leads++;
        } else if (/끝이 보입|불빛이 가깝/.test(call.say)) {
          const d = playerDistance(after, call.player!);
          expect(d).toBeLessThanOrEqual(CLOSE);
          expect(call.say).toContain(`${d}칸`);
          near++;
        } else if (/뒤집었|믿을 수 없/.test(call.say)) {
          const f = fightsIn(steps).find((x) => x.step === step)!;
          const odds = clashOdds(f.clip[0], f.attacker, f.target)!;
          const mine = f.result === f.attacker ? odds : 1 - odds;
          expect(mine).toBeLessThanOrEqual(UPSET);
          expect(call.say).toContain(percent(mine));
          upsets++;
        } else if (/뒤집습니다|질 뻔한/.test(call.say)) {
          const clip = fightsIn(steps).find((x) => x.step === step)!.clip;
          expect(clip.some((x) => x.action.type === 'card' && !!x.action.item)).toBe(true);
          cards++;
        }
      }
    }
    expect(Math.min(leads, near, upsets, clashes)).toBeGreaterThan(5);
    expect(cards).toBeGreaterThan(0);
  });

  it('마지막 걸음에는 이긴 쪽과 턴 수를 말한다', () => {
    for (const { calls, end } of games) {
      const last = calls.at(-1)!.call;
      expect(last.weight).toBe(4);
      if (!end.forfeit) expect(last.say).toContain(`${end.turn.number}턴 만에`);
    }
  });

  it('다시보기에서 자리를 건너뛰면 지금 형세부터 다시 보고, 없던 선두 바뀜을 지어내지 않는다', () => {
    let s = createGame(sampleConfig(3, 4)).state;
    const c = new Caster(nick);
    c.opening(s);
    for (let i = 0; i < 60 && s.pending.kind !== 'over'; i++) s = applyAction(s, botAction(s)).state;
    for (let i = 0; i < 12 && s.pending.kind !== 'over'; i++) {
      const was = standing(s);
      const action = botAction(s);
      const r = applyAction(s, action);
      const call = c.hear([{ before: s, action, after: r.state, events: r.events }]);
      if (i === 0 && was[0].left < was[1].left && standing(r.state)[0].side === was[0].side) expect(call?.say ?? '').not.toMatch(/선두가|나섭니다!/);
      s = r.state;
    }
  });
});
