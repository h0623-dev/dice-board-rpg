import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM, FormationSearch, FormationTrial, TRIAL_GAMES, formationKey, formationProblems, starterCards, type UnitConfig } from '../src/rules';

const solo = (...ids: string[]): UnitConfig[] => ids.map((chessman) => ({ members: [{ chessman, slot: 'attack' as const }] }));
const run = (s: FormationSearch) => {
  while (!s.done) s.step();
  return s.result!;
};

describe('센 편성 찾기', () => {
  it('쓸 수 있는 카드로만, 출전할 수 있는 편성을 찾고 판 수가 맞음', () => {
    const allowed = new Set(Object.keys(starterCards()));
    const s = new FormationSearch(DEFAULT_ROOM, 7, { allowed });
    expect(s.result).toBeNull();
    const r = run(s);
    expect(s.games).toBe(s.total);
    expect(r.trial.stats.games).toBe(TRIAL_GAMES);
    expect(formationProblems(r.units, null)).toEqual([]);
    for (const u of r.units) for (const m of u.members) expect(allowed.has(m.chessman)).toBe(true);
    // 마지막 시험은 「편성 시험」과 똑같은 결과
    const again = new FormationTrial(r.units, DEFAULT_ROOM);
    while (!again.done) again.step();
    expect(again.stats).toEqual(r.trial.stats);
  }, 30_000);

  it('카드가 한 장뿐이면 그 한 장을, 지금 편성이 그것이면 same', () => {
    const r = run(new FormationSearch(DEFAULT_ROOM, 3, { allowed: new Set(['kay']), current: solo('kay') }));
    expect(r.units).toEqual(solo('kay'));
    expect(r.same).toBe(true);
  }, 30_000);

  it('없는 카드가 든 지금 편성은 후보에 넣지 않고, 카드가 없으면 오류', () => {
    const s = new FormationSearch(DEFAULT_ROOM, 3, { allowed: new Set(['kay']), current: solo('ragen') });
    expect(s.candidates).toBe(1);
    expect(s.best).toEqual(solo('kay'));
    expect(() => new FormationSearch(DEFAULT_ROOM, 3, { allowed: new Set() })).toThrow();
    // 소환수치 상한에 걸려 쓸 카드가 없을 때도
    expect(() => new FormationSearch({ ...DEFAULT_ROOM, summonCap: 1 }, 3)).toThrow();
  });

  it('편성 열쇠는 팀 순서와 상관없음', () => {
    expect(formationKey(solo('kay', 'ragen'))).toBe(formationKey(solo('ragen', 'kay')));
    expect(formationKey(solo('kay'))).not.toBe(formationKey(solo('ragen')));
  });
});
