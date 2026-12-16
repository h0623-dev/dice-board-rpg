import { describe, expect, it } from 'vitest';
import { MAPS, THREE_BEACONS, mapOverview } from '../src/rules';

describe('맵 미리보기 수치', () => {
  it('모든 맵에서 말이 되는 값', () => {
    for (const m of MAPS) {
      const s = mapOverview(m);
      expect(s.tiles).toBe(m.tiles.length);
      expect(s.shortest).toBeGreaterThan(10);
      expect(s.shortest).toBeLessThan(s.tiles);
      expect(s.goals).toBeGreaterThanOrEqual(1);
      expect(s.keepers).toBe(m.keepers.length);
    }
  });
  it('세 봉화대 들판은 도착 칸 셋, 갈림길 하나 이상, 관문 있음', () => {
    const s = mapOverview(THREE_BEACONS);
    expect(s.goals).toBe(3);
    expect(s.shortest).toBe(27);
    expect(s.forks).toBeGreaterThanOrEqual(1);
    expect(s.gates).toBeGreaterThan(0);
  });
});
