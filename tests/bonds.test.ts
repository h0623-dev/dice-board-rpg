import { describe, expect, it } from 'vitest';
import { BONDS, CHESSMEN, INTROS, addBonds, applyAction, bondBetween, bondById, bondsMet, bondsOf, botAction, createGame, emptySave, parseBonds, parseSave, readBond, type Action, type GameConfig, type UnitConfig } from '../src/rules';
import { MAPS } from '../src/rules';

const solo = (id: string): UnitConfig => ({ members: [{ chessman: id, slot: 'attack' }] });
const config = (a: string[], b: string[], seed: number): GameConfig => ({ map: MAPS.find((m) => m.id === 'crimson-arena')!, seed, players: [{ name: '가', units: a.map(solo) }, { name: '나', units: b.map(solo) }] });
const play = (c: GameConfig) => {
  let s = createGame(c).state;
  const actions: Action[] = [];
  const fights: string[][] = [];
  while (s.pending.kind !== 'over') {
    const a = botAction(s);
    actions.push(a);
    const before = s;
    const r = applyAction(s, a);
    s = r.state;
    for (const e of r.events) if (e.type === 'battle-start' && e.target?.kind === 'unit') {
      const target = e.target.id;
      const all = [...before.units, ...s.units];
      fights.push([e.unit, target].flatMap((id) => all.find((u) => u.id === id)?.members.map((m) => m.chessman) ?? []));
    }
  }
  return { actions, fights };
};

describe('인연 이야기 자료', () => {
  it('스무 짝, 있는 체스맨끼리, id·제목·짝이 겹치지 않음', () => {
    expect(BONDS).toHaveLength(20);
    const ids = new Set(CHESSMEN.map((c) => c.id));
    for (const b of BONDS) {
      for (const id of b.pair) expect(ids.has(id), id).toBe(true);
      expect(b.pair[0]).not.toBe(b.pair[1]);
    }
    expect(new Set(BONDS.map((b) => b.id)).size).toBe(20);
    expect(new Set(BONDS.map((b) => b.title)).size).toBe(20);
    expect(new Set(BONDS.map((b) => [...b.pair].sort().join())).size).toBe(20);
  });

  it('말은 네다섯 줄, 첫 두 줄은 서로 한마디씩, 한국어만', () => {
    for (const b of BONDS) {
      expect(b.lines.length, b.id).toBeGreaterThanOrEqual(4);
      expect(b.lines.length, b.id).toBeLessThanOrEqual(5);
      expect(b.lines[0][0]).not.toBe(b.lines[1][0]);
      for (const [, say] of b.lines) {
        expect(say.length, say).toBeLessThanOrEqual(36);
        expect(say).not.toMatch(/[A-Za-z]/);
      }
      expect(b.title).not.toMatch(/[A-Za-z]/);
    }
  });

  it('소개 한 줄이 모든 체스맨에게 있음', () => {
    expect(Object.keys(INTROS).sort()).toEqual(CHESSMEN.map((c) => c.id).sort());
    for (const v of Object.values(INTROS)) expect(v).toMatch(/^[^A-Za-z]{4,50}$/);
  });
});

describe('인연 찾기', () => {
  it('서로 다른 쪽에 있을 때만, 순서 상관없이 제목과 말하는 쪽을 앎', () => {
    expect(bondBetween(['rokan', 'toan'], ['bardos'])).toEqual({ bond: bondById('reunion'), aSide: 0 });
    expect(bondBetween(['bardos'], ['kay', 'rokan'])).toEqual({ bond: bondById('reunion'), aSide: 1 });
    expect(bondById('reunion')!.title).toBe('백 년 만의 재회');
    expect(bondBetween(['rokan', 'bardos'], ['kay'])).toBeNull();
    expect(bondsOf('rokan').map((b) => b.id)).toEqual(['reunion', 'bedtime-hero', 'passed-banner']);
    expect(bondsOf('ivo')).toEqual([]);
  });

  it('내 편성에 둘 다 있으면 열리고, 상대 편성에만 있으면 안 열림', () => {
    const c = config(['oren', 'finn'], ['pia', 'toan'], 1);
    expect(bondsMet(c, [], [0])).toEqual(['star-road']);
    expect(bondsMet(c, [], [1])).toEqual(['hymn-and-dirge']);
    expect(bondsMet(c, [], [])).toEqual([]);
  });

  it('흩어져 있으면 내 체스맨과 실제로 싸운 판에서만 열림', () => {
    let [met, not] = [0, 0];
    for (let seed = 1; seed <= 24; seed++) {
      const c = config(['oren', 'ivo'], ['finn', 'karn'], seed);
      const { actions, fights } = play(c);
      const fought = fights.some((f) => f.includes('oren') && f.includes('finn'));
      expect(bondsMet(c, actions, [0]).includes('star-road')).toBe(fought);
      expect(bondsMet(c, actions, [1]).includes('star-road')).toBe(fought);
      if (fought) met++;
      else not++;
    }
    expect(met).toBeGreaterThan(0);
    expect(not).toBeGreaterThan(0);
  });
});

describe('인연 기록', () => {
  it('처음 열린 것만 새 이야기, 읽은 것은 다시 새것이 되지 않음', () => {
    const a = addBonds(undefined, ['star-road', 'nope']);
    expect(a.log).toEqual({ 'star-road': 0 });
    expect(a.fresh.map((b) => b.id)).toEqual(['star-road']);
    const read = readBond(a.log, 'star-road');
    expect(read).toEqual({ 'star-road': 1 });
    expect(addBonds(read, ['star-road'])).toEqual({ log: { 'star-road': 1 }, fresh: [] });
    expect(readBond(read, 'reunion')).toEqual(read);
  });

  it('저장했다 읽어도 같고, 깨진 값은 버림', () => {
    const save = { ...emptySave(), bonds: { reunion: 1 as const, 'star-road': 0 as const } };
    expect(parseSave(JSON.stringify(save)).bonds).toEqual(save.bonds);
    expect(parseSave(JSON.stringify(emptySave())).bonds).toBeUndefined();
    expect(parseBonds({ reunion: 2, nope: 1, 'star-road': 'x' })).toBeNull();
    expect(parseBonds('x')).toBeNull();
  });
});
