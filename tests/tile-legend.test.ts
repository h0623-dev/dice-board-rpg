import { describe, expect, it } from 'vitest';
import { MAPS, TILE_HELP, createGame, sampleConfig, tileLegend } from '../src/rules';

describe('이 맵의 칸 안내', () => {
  it('출발·도착이 먼저, 빈 칸 빼고, 개수 합이 맞음', () => {
    for (const map of MAPS) {
      const s = createGame({ ...sampleConfig(1, 4), map }).state;
      const rows = tileLegend(s);
      expect(rows[0].kind).toBe('start');
      expect(rows[1].kind).toBe('goal');
      expect(rows.some((r) => r.kind === 'empty' || r.kind === 'deco')).toBe(false);
      const total = map.tiles.filter((t) => t.kind !== 'empty' && t.kind !== 'deco').length;
      expect(rows.reduce((n, r) => n + r.count, 0)).toBe(total);
      for (const r of rows) expect(TILE_HELP[r.kind].length).toBeGreaterThan(0);
      for (let i = 3; i < rows.length; i++) expect(rows[i - 1].count).toBeGreaterThanOrEqual(rows[i].count);
    }
  });
});
