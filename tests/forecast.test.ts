import { describe, expect, it } from 'vitest';
import { postText } from '../src/game/advice';
import { applyAction, battleDiffs, botAction, createGame, forecastBattle, forecastCard, Rng, sampleConfig, unitById, winChance, type Action, type Combatant, type GameState, type PostForecast, type Side } from '../src/rules';

const fighter = (o: Partial<Combatant>): Combatant => ({ name: '', dice: 3, slotAttribute: 'none', intellect: 0, intellectAttribute: null, extraDice: 0, flatBonus: 0, fixedTotal: null, mirrorSpear: false, isKeeper: false, ...o });

/** 이 행동을 하고 전투가 끝날 때까지 카드를 내지 않음 → 누가 졌고 어디로 갔나 */
function fight(s: GameState, a: Action, seed: number): { loser: Side; start: boolean; back: number } | null {
  const b0 = s.battle ?? null;
  const att = b0?.attacker ?? (s.pending.kind === 'attack' ? s.pending.unit : '');
  const target = b0?.target ?? (a.type === 'attack' ? a.target! : null)!;
  let r = applyAction({ ...s, rng: new Rng(seed).state }, a);
  const events = [...r.events];
  for (let n = 0; n < 10 && r.state.pending.kind === 'battle-card' && r.state.battle; n++) {
    r = applyAction(r.state, { type: 'card', item: null });
    events.push(...r.events);
  }
  const back = events.find((e) => e.type === 'retreat');
  if (!back) return target.kind === 'keeper' && !r.state.keepers.some((k) => k.id === target.id) ? { loser: 'defender', start: true, back: 0 } : null;
  const before = unitById(s, back.unit!);
  return { loser: back.unit === att ? 'attacker' : 'defender', start: back.tile === s.map.start, back: before.trail.length - 1 - before.trail.lastIndexOf(back.tile!) };
}

describe('싸움 미리 셈', () => {
  it('실제로 여러 번 싸워 본 것과 비슷함 (싸움 고르기 · 노획한 창 · 굴린 뒤 카드)', { timeout: 40000 }, () => {
    const N = 250;
    const seen = { attack: 0, spear: 0, keeper: 0, post: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      let s: GameState = createGame(sampleConfig(seed, 2 + (seed % 5))).state;
      for (let n = 0; n < 1500 && s.pending.kind !== 'over'; n++) {
        const p = s.pending;
        const pre: [Action, ReturnType<typeof forecastBattle>][] = [];
        if (p.kind === 'attack' && seen.attack < 8) {
          seen.attack += 1;
          pre.push([{ type: 'attack', target: p.targets[0] }, forecastBattle(s, p.unit, p.targets[0])]);
        }
        if (p.kind === 'battle-card' && p.phase === 'pre' && seen.spear < 8) {
          seen.spear += 1;
          if (s.battle!.target.kind === 'keeper') seen.keeper += 1;
          for (const item of [null, 'mirror-spear'] as const) {
            const f = forecastCard(s, item)!;
            if ('pre' in f) pre.push([{ type: 'card', item }, f.pre]);
          }
        }
        for (const [a, f] of pre) {
          const got = { attacker: { start: 0, back: 0, steps: 0 }, defender: { start: 0, back: 0, steps: 0 } };
          for (let k = 0; k < N; k++) {
            const r = fight(s, a, seed * 1000 + k);
            if (!r) continue;
            if (r.start) got[r.loser].start += 1 / N;
            else {
              got[r.loser].back += 1 / N;
              got[r.loser].steps += r.back / N;
            }
          }
          for (const side of ['attacker', 'defender'] as const) {
            expect(Math.abs(got[side].start - f[side].start), JSON.stringify([a, got, f])).toBeLessThan(0.11);
            expect(Math.abs(got[side].back - f[side].back), JSON.stringify([a, got, f])).toBeLessThan(0.11);
            expect(Math.abs(got[side].steps - f[side].back * f[side].steps), JSON.stringify([a, got, f])).toBeLessThan(0.5);
          }
          expect(f.attacker.start + f.attacker.back + f.defender.start + f.defender.back).toBeCloseTo(1, 9);
          expect(f.win).toBeCloseTo(f.defender.start + f.defender.back, 9);
        }
        // 굴린 뒤 카드는 어림이 아니라 정확히 맞아야 함
        if (p.kind === 'battle-card' && p.phase === 'post') {
          for (const item of [null, ...p.options]) {
            const f = forecastCard(s, item)!;
            if (!('post' in f)) throw new Error('굴린 뒤인데 결과가 없음');
            if (f.post.outcome.kind === 'tie') continue;
            seen.post += 1;
            const r = fight(s, { type: 'card', item }, 1);
            if (f.post.outcome.kind === 'win') {
              expect(r?.loser).toBe(f.post.outcome.loser);
              if (f.post.back === 'start') expect(r?.start).toBe(true);
              else expect(r?.back).toBe(f.post.back);
            } else expect(r === null || f.post.outcome.kind === 'mutual-ruin').toBe(true);
          }
        }
        s = applyAction(s, botAction(s)).state;
      }
    }
    expect(seen.attack).toBe(8);
    expect(seen.spear).toBe(8);
    expect(seen.post).toBeGreaterThan(20);
  });

  it('동점은 다시 굴림: 확률의 합은 늘 1, 노획한 창은 다시 굴릴 때 사라짐', () => {
    for (const [a, d] of [
      [fighter({}), fighter({ dice: 5 })],
      [fighter({ mirrorSpear: true }), fighter({ dice: 4, intellect: 2, intellectAttribute: 'cup' })],
      [fighter({ fixedTotal: 24 }), fighter({ fixedTotal: 24 })],
      [fighter({ fixedTotal: 24, mirrorSpear: true }), fighter({ dice: 6 })],
    ] as const) {
      const sum = [...battleDiffs(a, d, 'none').values()].reduce((x, y) => x + y, 0);
      expect(sum).toBeCloseTo(1, 9);
      expect(battleDiffs(a, d, 'none').has(0)).toBe(false);
    }
    // 1개 대 1개에 창은 +0개라 그대로 반반
    expect(winChance(fighter({ dice: 1, mirrorSpear: true }), fighter({ dice: 1 }), 'none')).toBeCloseTo(0.5, 9);
    expect(winChance(fighter({ mirrorSpear: true }), fighter({ dice: 4 }), 'none')).toBeGreaterThan(winChance(fighter({}), fighter({ dice: 4 }), 'none'));
    // 고정값끼리 같으면 주사위로
    expect(winChance(fighter({ fixedTotal: 24 }), fighter({ fixedTotal: 24 }), 'none')).toBeCloseTo(0.5, 9);
  });

  it('굴린 뒤 카드 글: 내 값을 먼저, 수문장은 쓰러짐으로', () => {
    const roll = (a: number, d: number) => ({ attacker: { total: a }, defender: { total: d } }) as PostForecast['roll'];
    const f = (o: Partial<PostForecast>): PostForecast => ({ roll: roll(12, 18), outcome: { kind: 'win', winner: 'defender', loser: 'attacker', diff: 6, loserToStart: false }, applied: true, back: 6, keeper: false, ...o });
    expect(postText(f({}), 'attacker')).toBe('12 대 18 져요 · 나 6칸 뒤로');
    expect(postText(f({}), 'defender')).toBe('18 대 12 이겨요 · 상대 6칸 뒤로');
    expect(postText(f({ applied: false, back: 'start' }), 'attacker')).toBe('효과 없음 · 12 대 18 져요 · 나 출발점으로');
    expect(postText(f({ roll: roll(18, 12), outcome: { kind: 'win', winner: 'attacker', loser: 'defender', diff: 6, loserToStart: false }, back: 'start', keeper: true }), 'attacker')).toBe('18 대 12 이겨요 · 수문장을 쓰러뜨려요');
    expect(postText(f({ roll: roll(12, 12), outcome: { kind: 'tie' }, back: null }), 'attacker')).toBe('12 대 12 동점 · 다시 굴려요');
    expect(postText(f({ outcome: { kind: 'void' }, back: null }), 'attacker')).toContain('전투 무효');
    expect(postText(f({ outcome: { kind: 'mutual-ruin' }, back: null, keeper: true }), 'attacker')).toContain('수문장은 사라져요');
  });
});
