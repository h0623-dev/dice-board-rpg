import type { MapDef, TileDef, TileId } from '../map';
import type { TileKind } from '../tiles';

function t(id: TileId, kind: TileKind, next: TileId | TileId[], x: number, y: number, warpTo?: TileId): TileDef {
  return { id, kind, next: Array.isArray(next) ? next : [next], pos: [x, y], ...(warpTo ? { warpTo } : {}) };
}

/**
 * 관문 회랑 (A안 이름 「무너진 왕도의 성문들」, 2장) — 짧고 빠른 관문(워프)형 맵. 배치는 전부 새로 설계 [기획서 13절]
 * 짧은 길 기준 40칸. 갈림길 2곳, 관문 4쌍(초록·황색 양방향 1쌍씩, 파랑 단방향 2개), 수문장 1.
 * 칸 번호(c·u·l 뒤 숫자) = 짧은 길로 왔을 때 출발점에서의 거리.
 * 좌표는 M1 임시값이며 M2 필드 화면에서 다시 배치합니다.
 */
export const GATE_CORRIDOR: MapDef = {
  id: 'gate-corridor',
  name: '무너진 왕도의 성문들',
  baseGp: 30,
  attribute: 'none',
  start: 'c00',
  keepers: [{ tile: 'u28', keeper: 'armor-bug' }],
  tiles: [
    t('c00', 'start', 'c01', 0, 2),
    t('c01', 'empty', 'c02', 1, 2),
    t('c02', 'chest', 'c03', 2, 2),
    t('c03', 'dash3', 'c04', 3, 2),
    t('c04', 'empty', 'c05', 4, 2),
    t('c05', 'gate-green', 'c06', 5, 2, 'c20'),
    t('c06', 'luck', 'c07', 6, 2),
    t('c07', 'attr-sword', 'c08', 7, 2),
    t('c08', 'empty', 'c09', 8, 2),
    t('c09', 'mana-spring', ['u10', 'l10'], 9, 2),
    // 첫 갈림길 위쪽: 짧고 위험한 길
    t('u10', 'crossroads', 'u11', 10, 1),
    t('u11', 'empty', 'u12', 11.7, 1),
    t('u12', 'jail', 'u13', 13.3, 1),
    t('u13', 'dash4', 'c14', 15, 1),
    // 첫 갈림길 아래쪽: 길지만 안전한 길
    t('l10', 'empty', 'l11', 10, 3),
    t('l11', 'chest', 'l12', 11, 3),
    t('l12', 'mana-trial', 'l13', 12, 3),
    t('l13', 'gate-yellow', 'l14', 13, 3, 'l26'),
    t('l14', 'empty', 'l15', 14, 3),
    t('l15', 'blessing', 'c14', 15, 3),
    t('c14', 'empty', 'c15', 16, 2),
    t('c15', 'attr-cup', 'c16', 17, 2),
    t('c16', 'gate-blue', 'c17', 18, 2, 'c23'),
    t('c17', 'misfortune', 'c18', 19, 2),
    t('c18', 'mystery', 'c19', 20, 2),
    t('c19', 'empty', 'c20', 21, 2),
    t('c20', 'gate-green', 'c21', 22, 2, 'c05'),
    t('c21', 'arena', 'c22', 23, 2),
    t('c22', 'chest', 'c23', 24, 2),
    t('c23', 'empty', 'c24', 25, 2),
    t('c24', 'attr-wand', ['u25', 'l25'], 26, 2),
    // 둘째 갈림길 위쪽: 짧지만 저주의 칸과 수문장
    t('u25', 'whim', 'u26', 27, 1),
    t('u26', 'curse', 'u27', 28.3, 1),
    t('u27', 'dash3', 'u28', 29.7, 1),
    t('u28', 'empty', 'c29', 31, 1),
    // 둘째 갈림길 아래쪽: 한 칸 길고, 황색 관문이 첫 갈림길로 되돌려 보낼 수 있음
    t('l25', 'empty', 'l26', 27, 3),
    t('l26', 'gate-yellow', 'l27', 28, 3, 'l13'),
    t('l27', 'mana-spring', 'l28', 29, 3),
    t('l28', 'attr-disk', 'l29', 30, 3),
    t('l29', 'empty', 'c29', 31, 3),
    t('c29', 'empty', 'c30', 32, 2),
    t('c30', 'jail', 'c31', 33, 2),
    t('c31', 'chest', 'c32', 34, 2),
    t('c32', 'gate-blue', 'c33', 35, 2, 'c36'),
    t('c33', 'crossroads', 'c34', 36, 2),
    t('c34', 'empty', 'c35', 37, 2),
    t('c35', 'mystery', 'c36', 38, 2),
    t('c36', 'empty', 'c37', 39, 2),
    t('c37', 'dash3', 'c38', 40, 2),
    t('c38', 'luck', 'c39', 41, 2),
    t('c39', 'goal', [], 42, 2),
  ],
};

// ─── 고리형 맵 좌표 도우미 (좌표 = 땅 위 칸 단위, 화면에서는 비스듬히 눌러 그림) ───

type Pt = [number, number];
const round2 = (v: number) => Math.round(v * 100) / 100;

/** 원 위의 점. 각도는 도(°), 0 = 동쪽, 90 = 북쪽(화면 위) */
function onRing(cx: number, cy: number, r: number, deg: number): Pt {
  const a = (deg * Math.PI) / 180;
  return [round2(cx + r * Math.cos(a)), round2(cy - r * Math.sin(a))];
}

/** 원호 위 칸 n개 (양 끝 각도는 빼고 고르게) */
function arcPts(cx: number, cy: number, r: number, from: number, to: number, n: number): Pt[] {
  return Array.from({ length: n }, (_, i) => onRing(cx, cy, r, from + ((to - from) * (i + 1)) / (n + 1)));
}

/** 두 점 사이 직선 위 칸 n개 (양 끝은 빼고) */
function linePts(a: Pt, b: Pt, n: number): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const k = (i + 1) / (n + 1);
    return [round2(a[0] + (b[0] - a[0]) * k), round2(a[1] + (b[1] - a[1]) * k)] as Pt;
  });
}

/** 칸 id 목록을 차례로 잇는 칸들. 마지막 칸은 `last`로 이어짐 */
function chain(ids: TileId[], kinds: TileKind[], pts: Pt[], last: TileId, warps: Record<TileId, TileId> = {}): TileDef[] {
  return ids.map((id, i) => t(id, kinds[i], ids[i + 1] ?? last, pts[i][0], pts[i][1], warps[id]));
}

const seq = (prefix: string, from: number, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${String(from + i).padStart(2, '0')}`);

// 고리 셋: A 왼쪽 아래, B 가운데 위, C 오른쪽 위. 도착은 아래 가운데.
// 고리를 나가는 길은 고리 바깥쪽으로 곧게 뻗어 다음 고리에 닿음 (다리가 이웃 칸에 붙지 않게)
const RA = { cx: 5, cy: 13, r: 3 };
const A_IN = onRing(RA.cx, RA.cy, RA.r, 270);
const A_OUT = onRing(RA.cx, RA.cy, RA.r, 60);
/** 고리 A에서 60° 방향으로 반지름 + 다리 4칸 + 반지름 */
const RB = { cx: round2(RA.cx + 10 * Math.cos(Math.PI / 3)), cy: round2(RA.cy - 10 * Math.sin(Math.PI / 3)), r: 3 };
const B_IN = onRing(RB.cx, RB.cy, RB.r, 240);
const B_OUT = onRing(RB.cx, RB.cy, RB.r, 0);
/** 고리 B에서 동쪽으로 반지름 + 다리 6칸 + 반지름 */
const RC = { cx: RB.cx + 12, cy: RB.cy, r: 3 };
const C_IN = onRing(RC.cx, RC.cy, RC.r, 180);
const C_OUT = onRing(RC.cx, RC.cy, RC.r, 270);
const GOAL_AT: Pt = [17, 15.5];

/**
 * 세 고리 숲길 (A안 이름 「국경 숲 세 갈래 길」, 1장) — 원작 맵들처럼 길이 고리 모양으로 갈라졌다 다시 만나는 맵. 배치는 전부 새로 설계 [기획서 13절]
 * 짧은 길로 41걸음. 고리(갈림길) 3개, 관문 3개(초록·황색 양방향 1쌍씩, 파랑 단방향 1), 수문장 1.
 * - c00~c41: 출발에서 고리마다 짧은 쪽으로 간 길 (번호 = 출발점에서의 거리)
 * - aw: 고리 A 서쪽 긴 길, bn: 고리 B 북쪽 긴 길, cn: 고리 C 북동쪽 긴 길
 * 긴 길은 보물·마력·축복이 많고, 관문으로 다음 고리에 건너뛸 수 있음. 짧은 길은 저주·불운·감옥·수문장.
 */
export const RING_WOODS: MapDef = {
  id: 'ring-woods',
  name: '국경 숲 세 갈래 길',
  baseGp: 30,
  attribute: 'none',
  start: 'c00',
  keepers: [{ tile: 'c28', keeper: 'armor-bug' }],
  tiles: [
    t('c00', 'start', 'c01', 5, 18),
    t('c01', 'empty', 'c02', 5, 17),
    // 고리 A: 동쪽(짧은 길) c03~c09, 서쪽(긴 길) aw01~aw10
    t('c02', 'empty', ['c03', 'aw01'], A_IN[0], A_IN[1]),
    ...chain(seq('c', 3, 7), ['chest', 'dash3', 'empty', 'misfortune', 'attr-sword', 'empty', 'mystery'], arcPts(RA.cx, RA.cy, RA.r, 270, 420, 7), 'c10'),
    ...chain(seq('aw', 1, 10), ['empty', 'chest', 'mana-trial', 'empty', 'gate-green', 'blessing', 'empty', 'luck', 'chest', 'empty'], arcPts(RA.cx, RA.cy, RA.r, 270, 60, 10), 'c10', { aw05: 'bn03' }),
    t('c10', 'empty', 'c11', A_OUT[0], A_OUT[1]),
    ...chain(seq('c', 11, 3), ['empty', 'jail', 'attr-cup'], linePts(A_OUT, B_IN, 3), 'c14'),
    // 고리 B: 남동쪽(짧은 길) c15~c19, 북쪽(긴 길) bn01~bn12
    t('c14', 'mana-spring', ['c15', 'bn01'], B_IN[0], B_IN[1]),
    ...chain(seq('c', 15, 5), ['curse', 'whim', 'dash3', 'misfortune', 'empty'], arcPts(RB.cx, RB.cy, RB.r, 240, 360, 5), 'c20'),
    ...chain(
      seq('bn', 1, 12),
      ['empty', 'chest', 'gate-green', 'empty', 'mana-spring', 'luck', 'gate-yellow', 'empty', 'chest', 'blessing', 'empty', 'dash3'],
      arcPts(RB.cx, RB.cy, RB.r, 240, 0, 12),
      'c20',
      { bn03: 'aw05', bn07: 'cn05' },
    ),
    t('c20', 'attr-wand', 'c21', B_OUT[0], B_OUT[1]),
    ...chain(seq('c', 21, 5), ['empty', 'arena', 'chest', 'attr-disk', 'empty'], linePts(B_OUT, C_IN, 5), 'c26'),
    // 고리 C: 남서쪽(짧은 길, 수문장) c27~c30, 북동쪽(긴 길) cn01~cn13
    t('c26', 'mystery', ['c27', 'cn01'], C_IN[0], C_IN[1]),
    ...chain(seq('c', 27, 4), ['whim', 'empty', 'dash3', 'crossroads'], arcPts(RC.cx, RC.cy, RC.r, 180, 270, 4), 'c31'),
    ...chain(
      seq('cn', 1, 13),
      ['empty', 'chest', 'mana-trial', 'luck', 'gate-yellow', 'empty', 'blessing', 'chest', 'empty', 'gate-blue', 'empty', 'dash3', 'empty'],
      arcPts(RC.cx, RC.cy, RC.r, 180, -90, 13),
      'c31',
      { cn05: 'bn07', cn10: 'c36' },
    ),
    t('c31', 'empty', 'c32', C_OUT[0], C_OUT[1]),
    ...chain(seq('c', 32, 9), ['empty', 'mana-spring', 'misfortune', 'empty', 'empty', 'luck', 'empty', 'chest', 'empty'], linePts(C_OUT, GOAL_AT, 9), 'c41'),
    t('c41', 'goal', [], GOAL_AT[0], GOAL_AT[1]),
  ],
};

export const MAPS: readonly MapDef[] = [RING_WOODS, GATE_CORRIDOR];

export function mapById(id: string): MapDef {
  const m = MAPS.find((x) => x.id === id);
  if (!m) throw new Error(`없는 맵: ${id}`);
  return m;
}
