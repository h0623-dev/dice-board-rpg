import { describe, expect, it } from 'vitest';
import {
  CRIMSON_ARENA,
  GRAND_MARCH,
  MAPS,
  MIRROR_GARDEN,
  SPIRAL_FORT,
  THREE_BEACONS,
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

describe('맵 7곳', () => {
  it('일곱 맵 모두 규칙에 맞고 봇끼리 끝까지 감', () => {
    expect(MAPS.map((m) => m.id)).toEqual(['ring-woods', 'gate-corridor', 'spiral-fort', 'crimson-arena', 'mirror-garden', 'grand-march', 'three-beacons']);
    for (const m of MAPS) {
      expect(validateMap(m), m.id).toEqual([]);
      for (let seed = 1; seed <= 4; seed++) expect(simulate({ ...sampleConfig(seed, 4), map: m }).finished, `${m.id} ${seed}`).toBe(true);
    }
  });

  it('새 맵: 이어진 칸은 1~1.6칸 간격, 이어지지 않은 칸끼리는 화면에서 겹치지 않음', () => {
    for (const m of [SPIRAL_FORT, CRIMSON_ARENA, MIRROR_GARDEN, GRAND_MARCH, THREE_BEACONS]) {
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

  it('세 봉화대: 도착 칸 셋, 갈래마다 하나씩 (북 < 가운데 < 남), 어느 봉화대든 닿으면 승리', () => {
    const goals = THREE_BEACONS.tiles.filter((t) => t.kind === 'goal').map((t) => t.id);
    expect(goals.sort()).toEqual(['m27', 'n22', 's32']);
    const fork = THREE_BEACONS.tiles.find((t) => t.next.length === 3)!;
    const [n, m, s] = fork.next.map((id) => distanceToGoal(THREE_BEACONS, id));
    expect(n).toBeLessThan(m);
    expect(m).toBeLessThan(s);
    // 남쪽 길이 가장 넉넉하고 북쪽 길이 가장 위험
    const count = (p: string, kinds: string[]) => THREE_BEACONS.tiles.filter((t) => t.id.startsWith(p) && kinds.includes(t.kind)).length;
    expect(count('s', ['chest', 'blessing'])).toBeGreaterThan(count('n', ['chest', 'blessing']));
    expect(count('n', ['jail', 'curse', 'crossroads', 'misfortune'])).toBeGreaterThan(count('s', ['jail', 'curse', 'crossroads', 'misfortune']));
    // 봇끼리 여러 판: 이긴 쪽은 세 봉화대 중 하나에 서 있음, 봉화대가 한 곳만 쓰이지 않음
    const used = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      const r = simulate({ ...sampleConfig(seed, 4), map: THREE_BEACONS });
      expect(r.finished).toBe(true);
      const at = r.state.units.map((u) => u.tile).filter((id) => goals.includes(id));
      expect(at.length).toBe(1);
      used.add(at[0]);
    }
    expect(used.size).toBeGreaterThanOrEqual(2);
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
