import { describe, expect, it } from 'vitest';
import {
  CRIMSON_ARENA,
  GRAND_MARCH,
  MAPS,
  MIRROR_GARDEN,
  SPIRAL_FORT,
  TILE_NAMES,
  distanceToGoal,
  sampleConfig,
  simulate,
  validateMap,
  type MapDef,
} from '../src/rules';

/** 화면에서 비스듬히 눌러 그리는 비율 (layout.ts WORLD_SQUASH) */
const SQUASH = 0.62;

function linked(m: MapDef): Set<string> {
  const s = new Set<string>();
  for (const t of m.tiles) for (const n of t.next) s.add(`${t.id}|${n}`).add(`${n}|${t.id}`);
  return s;
}

describe('맵 6곳', () => {
  it('여섯 맵 모두 규칙에 맞고 봇끼리 끝까지 감', () => {
    expect(MAPS.map((m) => m.id)).toEqual(['ring-woods', 'gate-corridor', 'spiral-fort', 'crimson-arena', 'mirror-garden', 'grand-march']);
    for (const m of MAPS) {
      expect(validateMap(m), m.id).toEqual([]);
      for (let seed = 1; seed <= 4; seed++) expect(simulate({ ...sampleConfig(seed, 4), map: m }).finished, `${m.id} ${seed}`).toBe(true);
    }
  });

  it('새 맵: 이어진 칸은 1~1.6칸 간격, 이어지지 않은 칸끼리는 화면에서 겹치지 않음', () => {
    for (const m of [SPIRAL_FORT, CRIMSON_ARENA, MIRROR_GARDEN, GRAND_MARCH]) {
      const pos = new Map(m.tiles.map((t) => [t.id, t.pos]));
      for (const t of m.tiles) {
        for (const n of t.next) {
          const [a, b] = [t.pos, pos.get(n)!];
          const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          expect(d, `${t.id}→${n}`).toBeGreaterThan(0.8);
          expect(d, `${t.id}→${n}`).toBeLessThan(1.6);
        }
      }
      const links = linked(m);
      for (let i = 0; i < m.tiles.length; i++) {
        for (let j = i + 1; j < m.tiles.length; j++) {
          const [a, b] = [m.tiles[i], m.tiles[j]];
          if (links.has(`${a.id}|${b.id}`)) continue;
          expect(Math.hypot(a.pos[0] - b.pos[0], (a.pos[1] - b.pos[1]) * SQUASH), `${m.id} ${a.id}-${b.id}`).toBeGreaterThanOrEqual(1.1);
        }
      }
    }
  });

  it('나선 요새: 갈림길 없는 69칸, 관문이 안쪽 고리로 건너뜀', () => {
    expect(SPIRAL_FORT.tiles).toHaveLength(69);
    expect(SPIRAL_FORT.tiles.every((t) => t.next.length <= 1)).toBe(true);
    expect(distanceToGoal(SPIRAL_FORT, 's00')).toBe(68);
    for (const id of ['s05', 's16', 's28']) {
      const g = SPIRAL_FORT.tiles.find((t) => t.id === id)!;
      expect(distanceToGoal(SPIRAL_FORT, g.warpTo!)).toBeLessThan(distanceToGoal(SPIRAL_FORT, id) - 20);
    }
    expect(SPIRAL_FORT.tiles.filter((t) => t.kind === 'dash3' || t.kind === 'dash4').length).toBeGreaterThanOrEqual(7);
  });

  it('결투 원형장: 세 갈래 중 가운데가 가장 짧고 결투장 칸이 많음', () => {
    const fork = CRIMSON_ARENA.tiles.find((t) => t.next.length === 3)!;
    const [up, mid, down] = fork.next.map((id) => distanceToGoal(CRIMSON_ARENA, id));
    expect(mid).toBeLessThan(up);
    expect(mid).toBeLessThan(down);
    const middle = CRIMSON_ARENA.tiles.filter((t) => t.id.startsWith('m'));
    expect(middle.filter((t) => t.kind === 'arena').length).toBe(4);
    expect(CRIMSON_ARENA.tiles.filter((t) => t.kind === 'chest').length).toBeGreaterThanOrEqual(8);
  });

  it('거울 정원: 갈림길 4곳은 위·아래 길이가 같고 운 칸이 대부분', () => {
    const forks = MIRROR_GARDEN.tiles.filter((t) => t.next.length === 2);
    expect(forks).toHaveLength(4);
    for (const f of forks) {
      const [a, b] = f.next.map((id) => distanceToGoal(MIRROR_GARDEN, id));
      expect(a).toBe(b);
    }
    const luck = MIRROR_GARDEN.tiles.filter((t) => ['mystery', 'whim', 'luck', 'misfortune', 'crossroads'].includes(t.kind)).length;
    expect(luck / MIRROR_GARDEN.tiles.length).toBeGreaterThan(0.5);
  });

  it('행군로: 100칸 넘음, 갈림길 4곳, 수문장 6, 모든 발판 종류', () => {
    expect(GRAND_MARCH.tiles.length).toBeGreaterThanOrEqual(100);
    expect(GRAND_MARCH.tiles.filter((t) => t.next.length === 2)).toHaveLength(4);
    expect(GRAND_MARCH.keepers).toHaveLength(6);
    const kinds = new Set(GRAND_MARCH.tiles.map((t) => t.kind));
    for (const k of Object.keys(TILE_NAMES)) expect(kinds.has(k as never), k).toBe(true);
  });
});
