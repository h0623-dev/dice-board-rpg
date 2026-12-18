import { describe, expect, it } from 'vitest';
import { championChessman, gameResult, sampleConfig, simulate, unitDistance, unitsOf } from '../src/rules';

describe('결과 창 대표 체스맨', () => {
  it('1위 플레이어의 도착한 유닛, 그 유닛의 공격 자리 체스맨', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = simulate(sampleConfig(seed, 4)).state;
      const winner = gameResult(s)[0].player;
      const id = championChessman(s, winner);
      const arrived = unitsOf(s, winner).find((u) => unitDistance(s, u) === 0)!;
      const lead = arrived.members.find((m) => m.slot === 'attack') ?? arrived.members[0];
      expect(id).toBe(lead.chessman);
    }
  });

  it('거리가 같으면 먼저 낸 유닛, 유닛이 없으면 null', () => {
    const s = simulate(sampleConfig(2, 2)).state;
    const loser = gameResult(s)[1].player;
    const units = unitsOf(s, loser);
    const same = { ...s, units: s.units.map((u) => (u.owner === loser ? { ...u, tile: units[0].tile } : u)) };
    const first = unitsOf(same, loser)[0];
    expect(championChessman(same, loser)).toBe((first.members.find((m) => m.slot === 'attack') ?? first.members[0]).chessman);
    expect(championChessman({ ...s, units: s.units.filter((u) => u.owner !== loser) }, loser)).toBeNull();
  });
});
