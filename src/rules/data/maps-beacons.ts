import type { MapDef } from '../map';
import type { TileKind } from '../tiles';
import { round2, t, type Pt } from './mapkit';

/**
 * 꺾은선을 따라 n칸을 고르게 놓음 (첫 점은 빼고 끝 점은 넣음). 칸 사이가 1칸쯤 되게 꺾은선 길이를 맞춤.
 */
function along(pts: Pt[], n: number): Pt[] {
  const seg = pts.slice(1).map((b, i) => Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  return Array.from({ length: n }, (_, k) => {
    let d = (total * (k + 1)) / n;
    let i = 0;
    while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
    const [a, b] = [pts[i], pts[i + 1]];
    const r = d / seg[i];
    return [round2(a[0] + (b[0] - a[0]) * r), round2(a[1] + (b[1] - a[1]) * r)] as Pt;
  });
}

/** 길 하나: 칸 종류 목록 끝에 도착 칸까지. 관문은 warps로 */
function road(prefix: string, kinds: TileKind[], pts: Pt[], warps: Record<string, string> = {}) {
  const spots = along(pts, kinds.length);
  const ids = kinds.map((_, i) => `${prefix}${String(i + 1).padStart(2, '0')}`);
  return ids.map((id, i) => t(id, kinds[i], ids[i + 1] ?? [], spots[i][0], spots[i][1], warps[id]));
}

const E: TileKind = 'empty';
const FORK: Pt = [5, 6];

/**
 * 세 봉화대 들판 (외전) — 도착 칸이 셋인 맵 [원작: 「맵에 GOAL이 여러 개일 수 있음」, 배치는 새로 설계 2026-12-17].
 * 출발 뒤 5칸에서 세 갈래로 나뉘고, 갈래마다 끝에 봉화대(도착 칸)가 하나씩 있음. 어느 봉화대든 먼저 닿으면 승리.
 * - 북쪽 길 (n, 출발에서 27칸): 가장 짧지만 감옥·저주·생사의 갈림길 둘·결투장·석상 괴물.
 * - 가운데 길 (m, 32칸): 보물과 마력이 적당, 투구벌레 하나.
 * - 남쪽 길 (s, 37칸): 가장 길지만 보물·축복·질주가 많고 파랑 관문으로 7칸을 건너뜀.
 * 초록 관문(북 12 ↔ 가운데 13)과 황색 관문(가운데 17 ↔ 남 20)으로 길을 바꿔 탈 수 있음.
 */
export const THREE_BEACONS: MapDef = {
  id: 'three-beacons',
  name: '세 봉화대 들판',
  baseGp: 35,
  attribute: 'none',
  start: 'c00',
  keepers: [
    { tile: 'n18', keeper: 'rock-giant' },
    { tile: 'm21', keeper: 'armor-bug' },
  ],
  tiles: [
    t('c00', 'start', 'c01', 0, 6),
    t('c01', E, 'c02', 1, 6),
    t('c02', 'chest', 'c03', 2, 6),
    t('c03', E, 'c04', 3, 6),
    t('c04', 'dash3', 'c05', 4, 6),
    t('c05', 'mana-spring', ['n01', 'm01', 's01'], FORK[0], FORK[1]),
    // 북쪽 길: 짧고 위험
    ...road(
      'n',
      // prettier-ignore
      [E, 'misfortune', 'dash3', E, 'jail', E, 'attr-sword', 'curse', E, 'crossroads', E, 'gate-green', 'arena', E, 'whim', 'dash3', E, E, 'misfortune', 'crossroads', E, 'goal'],
      [FORK, [5, 3], [8, 1], [12, 1], [24, 1]],
      { n12: 'm13' },
    ),
    // 가운데 길: 보통
    ...road(
      'm',
      // prettier-ignore
      [E, 'chest', 'dash3', E, 'luck', 'attr-cup', E, 'mystery', 'mana-spring', E, 'chest', E, 'gate-green', E, 'whim', 'mana-trial', 'gate-yellow', E, 'attr-wand', 'chest', E, 'dash3', 'misfortune', E, 'arena', E, 'goal'],
      [FORK, [8, 6], [11, 4.5], [15, 7.5], [19, 4.5], [23, 7.5], [29, 6]],
      { m13: 'n12', m17: 's20' },
    ),
    // 남쪽 길: 길지만 넉넉
    ...road(
      's',
      // prettier-ignore
      [E, 'chest', 'mana-spring', E, 'blessing', 'luck', E, 'dash4', 'chest', 'attr-disk', E, 'mana-trial', 'gate-blue', E, 'chest', E, 'luck', 'dash3', E, 'gate-yellow', 'chest', E, 'mana-spring', E, 'dash3', 'blessing', E, 'chest', E, 'luck', E, 'goal'],
      [FORK, [5, 9], [8, 11.5], [13, 12], [20, 10], [26, 12], [31, 11], [33, 9]],
      { s13: 's21', s20: 'm17' },
    ),
  ],
};
