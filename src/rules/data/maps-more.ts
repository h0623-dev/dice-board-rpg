import type { MapDef } from '../map';
import type { TileKind } from '../tiles';
import { arcPts, chain, linePts, polyline, row, seq, t } from './mapkit';

/**
 * 맵 3~6장 (기획서 13절). 배치는 전부 새로 설계. 원작에서 대응하는 역할만 참고:
 * 달팽이형(나선) · 전투 중심 · 운 중심 · 장거리 종합.
 */

const E: TileKind = 'empty';

/**
 * 나선 요새 (A안 「녹철단의 나선 요새」, 3장) — 바깥에서 안으로 도는 나선 (원작 '악마의 달팽이' 역할).
 * 갈림길 없이 69칸, 질주 칸이 많아 빠른 체스맨이 유리. 관문 3개가 안쪽 고리로 건너뜀(초록·황색은 양방향이라 되돌아갈 수도 있음).
 * 좌표: 바깥 10×12 직사각형에서 가로 2칸·세로 3칸씩 안으로. id = s + 출발점에서의 거리.
 */
export const SPIRAL_FORT: MapDef = {
  id: 'spiral-fort',
  name: '녹철단의 나선 요새',
  baseGp: 35,
  attribute: 'none',
  start: 's00',
  keepers: [
    { tile: 's33', keeper: 'armor-bug' },
    { tile: 's57', keeper: 'three-viper' },
  ],
  tiles: polyline(
    's',
    // 고리 사이: 가로 2칸, 세로 3칸 (비스듬히 눌러 그리면 세로가 짧아 보여서)
    [[0, 12], [10, 12], [10, 0], [0, 0], [0, 9], [8, 9], [8, 3], [2, 3], [2, 6], [6, 6]],
    // prettier-ignore
    [
      'start', E, 'chest', E, 'dash3', 'gate-blue', E, 'luck', E, 'dash3', // 0~9
      'attr-disk', E, 'mana-spring', E, 'dash4', E, 'gate-green', E, 'jail', E, // 10~19
      'chest', E, E, E, 'dash3', E, 'misfortune', E, 'gate-yellow', E, // 20~29
      'mystery', E, 'attr-wand', E, 'dash3', E, 'chest', E, 'crossroads', E, // 30~39
      'whim', E, E, 'dash4', E, 'chest', E, 'attr-sword', E, E, // 40~49
      'mana-trial', E, 'gate-green', 'dash3', E, E, 'chest', E, 'attr-cup', 'gate-yellow', // 50~59
      E, 'arena', E, 'blessing', E, 'luck', E, E, 'goal', // 60~68
    ],
    '',
    { s05: 's46', s16: 's52', s52: 's16', s28: 's59', s59: 's28' },
  ),
};

/**
 * 결투 원형장 (A안 「진홍단 결투 원형장」, 4장) — 전투 중심. 왼쪽에서 들어와 원형 경기장에서 세 갈래:
 * 가운데 지름길(11칸)은 결투장 칸 4개와 수문장이 지키는 대신 짧고, 위·아래 둘레길(18칸)은 보물이 많고 안전.
 * 초록 관문은 위·아래 둘레를 맞바꾸고, 황색 관문은 위 둘레 중간 ↔ 아래 둘레 끝.
 */
const ARENA_C = { cx: 12, cy: 6, r: 6 };
export const CRIMSON_ARENA: MapDef = {
  id: 'crimson-arena',
  name: '진홍단 결투 원형장',
  baseGp: 40,
  attribute: 'none',
  start: 'a00',
  keepers: [
    { tile: 'm08', keeper: 'rock-giant' },
    { tile: 'l11', keeper: 'skeleton' },
  ],
  tiles: [
    ...chain(seq('a', 0, 6), ['start', E, 'chest', 'attr-disk', E, 'mana-spring'], linePts([-1, 6], [6, 6], 6), 'a06'),
    t('a06', E, ['u01', 'm01', 'l01'], 6, 6),
    ...chain(
      seq('u', 1, 18),
      [E, 'chest', 'mana-spring', E, 'luck', 'gate-green', E, 'chest', 'attr-cup', 'gate-yellow', 'blessing', 'dash3', E, 'chest', 'mana-trial', E, E, E],
      arcPts(ARENA_C.cx, ARENA_C.cy, ARENA_C.r, 180, 0, 18),
      'a18',
      { u06: 'l06', u10: 'l14' },
    ),
    ...chain(seq('m', 1, 11), ['arena', 'chest', E, 'arena', 'attr-sword', 'arena', 'chest', E, 'arena', 'crossroads', 'chest'], linePts([6, 6], [18, 6], 11), 'a18'),
    ...chain(
      seq('l', 1, 18),
      [E, 'chest', 'jail', E, 'misfortune', 'gate-green', E, 'whim', 'attr-wand', 'mystery', E, 'chest', 'dash3', 'gate-yellow', 'curse', E, E, E],
      arcPts(ARENA_C.cx, ARENA_C.cy, ARENA_C.r, 180, 360, 18),
      'a18',
      { l06: 'u06', l14: 'u10' },
    ),
    t('a18', E, 'a19', 18, 6),
    ...chain(seq('a', 19, 5), ['chest', 'dash3', E, 'arena', 'luck'], linePts([18, 6], [24, 6], 5), 'a24'),
    t('a24', 'goal', [], 24, 6),
  ],
};

/**
 * 거울 정원 (A안 「청람단 거울 정원」, 5장) — 운 중심. S자 두 줄 길에 「거울 갈림길」 4곳:
 * 위·아래 갈래 길이는 같고 칸만 다름(수수께끼·변덕·행운·불운·생사의 갈림길). 초록 관문 한 쌍이 두 줄을 잇는 큰 도박.
 */
export const MIRROR_GARDEN: MapDef = {
  id: 'mirror-garden',
  name: '청람단 거울 정원',
  baseGp: 35,
  attribute: 'none',
  start: 'g00',
  keepers: [{ tile: 'r04', keeper: 'wisp' }],
  tiles: [
    ...row(
      'g',
      10,
      0,
      16,
      ['start', E, 'chest', 'mystery', E, 'gate-green', 'attr-cup', 'crossroads', E, 'mana-spring', 'whim'],
      [
        { at: 3, up: ['luck', 'whim', 'mystery'], down: ['misfortune', 'chest', 'whim'] },
        { at: 10, up: ['mystery', 'luck', 'blessing'], down: ['whim', 'jail', 'mystery'] },
      ],
      'r01',
      { g08: 'h08' },
    ),
    ...chain(seq('r', 1, 8), [E, 'chest', 'mystery', E, 'luck', 'attr-wand', E, 'misfortune'], arcPts(16, 7, 3, 270, 450, 8), 'h16'),
    ...row(
      'h',
      4,
      16,
      0,
      [E, 'mana-trial', 'mystery', E, 'attr-disk', 'gate-green', 'whim', E, 'luck', 'mystery', 'goal'],
      [
        { at: 14, up: ['luck', 'crossroads', 'chest'], down: ['whim', 'mystery', 'curse'] },
        { at: 7, up: ['blessing', 'whim', 'luck'], down: ['misfortune', 'mystery', 'crossroads'] },
      ],
      '',
      { h08: 'g08' },
    ),
  ],
};

/**
 * 행군로 (A안 「첫 등불 탑까지의 행군로」, 6장) — 장거리 종합 맵. 세 줄로 접힌 103칸, 갈림길 4곳,
 * 모든 발판 종류, 수문장 6(뒤로 갈수록 강함). 초록·황색 관문은 다음 줄로 크게 건너뛰거나 되돌아감, 파랑은 한 방향.
 */
export const GRAND_MARCH: MapDef = {
  id: 'grand-march',
  name: '첫 등불 탑까지의 행군로',
  baseGp: 50,
  attribute: 'none',
  start: 'a00',
  keepers: [
    { tile: 'a11', keeper: 'sting-wasp' },
    { tile: 'q04', keeper: 'armor-bug' },
    { tile: 'b18', keeper: 'three-viper' },
    { tile: 'c05', keeper: 'shadow-hound' },
    { tile: 'c16', keeper: 'storm-caster' },
    { tile: 'c21', keeper: 'blade-wraith' },
  ],
  tiles: [
    ...row(
      'a',
      12,
      0,
      24,
      ['start', E, 'chest', 'dash3', E, 'mana-spring', E, 'attr-sword', E, 'gate-green', 'luck', E, 'mystery', E, 'chest', 'jail', E, 'deco', 'attr-cup'],
      [
        { at: 5, up: ['chest', 'luck', E], down: ['misfortune', 'whim', E] },
        { at: 15, up: ['arena', 'chest', E], down: ['mana-trial', E, 'blessing'] },
      ],
      'q01',
      { a12: 'b09' },
    ),
    ...chain(seq('q', 1, 8), [E, 'chest', 'whim', E, 'dash4', E, 'mystery', E], arcPts(24, 9, 3, 270, 450, 8), 'b24'),
    ...row(
      'b',
      6,
      24,
      0,
      [E, 'chest', 'gate-yellow', E, 'attr-wand', 'misfortune', E, 'dash3', 'mana-spring', E, 'whim', E, 'gate-green', 'crossroads', 'chest', E, 'arena', 'luck', E, 'gate-blue', 'deco', E],
      [{ at: 14, up: ['chest', 'curse', 'dash3'], down: [E, 'mystery', 'mana-spring'] }],
      'w01',
      { b09: 'a12', b22: 'c04', b02: 'w04' },
    ),
    ...chain(seq('w', 1, 8), [E, 'chest', 'jail', E, 'luck', 'attr-disk', E, 'mystery'], arcPts(0, 3, 3, 270, 90, 8), 'c00'),
    ...row(
      'c',
      0,
      0,
      24,
      [E, 'chest', 'dash3', E, 'gate-yellow', E, 'whim', 'blessing', E, 'mystery', E, 'chest', 'crossroads', E, 'mana-trial', 'dash4', E, 'luck', E, 'chest', 'misfortune', 'goal'],
      [{ at: 9, up: ['luck', 'arena', E], down: ['chest', 'curse', 'whim'] }],
      '',
      { c04: 'b22' },
    ),
  ],
};
