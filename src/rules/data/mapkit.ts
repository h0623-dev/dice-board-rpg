import type { TileDef, TileId } from '../map';
import type { TileKind } from '../tiles';

/** 맵 좌표 도우미 (좌표 = 땅 위 칸 단위, 화면에서는 비스듬히 눌러 그림) */

export type Pt = [number, number];
export const round2 = (v: number) => Math.round(v * 100) / 100;

export function t(id: TileId, kind: TileKind, next: TileId | TileId[], x: number, y: number, warpTo?: TileId): TileDef {
  return { id, kind, next: kind === 'goal' ? [] : Array.isArray(next) ? next : [next], pos: [round2(x), round2(y)], ...(warpTo ? { warpTo } : {}) };
}

/** 원 위의 점. 각도는 도(°), 0 = 동쪽, 90 = 북쪽(화면 위) */
export function onRing(cx: number, cy: number, r: number, deg: number): Pt {
  const a = (deg * Math.PI) / 180;
  return [round2(cx + r * Math.cos(a)), round2(cy - r * Math.sin(a))];
}

/** 원호 위 칸 n개 (양 끝 각도는 빼고 고르게) */
export function arcPts(cx: number, cy: number, r: number, from: number, to: number, n: number): Pt[] {
  return Array.from({ length: n }, (_, i) => onRing(cx, cy, r, from + ((to - from) * (i + 1)) / (n + 1)));
}

/** 두 점 사이 직선 위 칸 n개 (양 끝은 빼고) */
export function linePts(a: Pt, b: Pt, n: number): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const k = (i + 1) / (n + 1);
    return [round2(a[0] + (b[0] - a[0]) * k), round2(a[1] + (b[1] - a[1]) * k)] as Pt;
  });
}

function need(what: string, got: number, want: number): void {
  if (got !== want) throw new Error(`${what}: 칸 종류 ${got}개, 자리 ${want}개`);
}

/** 칸 id 목록을 차례로 잇는 칸들. 마지막 칸은 `last`로 이어짐 */
export function chain(ids: TileId[], kinds: TileKind[], pts: Pt[], last: TileId, warps: Record<TileId, TileId> = {}): TileDef[] {
  need(ids[0] ?? 'chain', kinds.length, ids.length);
  return ids.map((id, i) => t(id, kinds[i], ids[i + 1] ?? last, pts[i][0], pts[i][1], warps[id]));
}

export const seq = (prefix: string, from: number, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${String(from + i).padStart(2, '0')}`);

/**
 * 꺾은선을 따라 1칸 간격으로 칸을 놓음 (각 마디 길이는 정수). 첫 점과 끝 점 포함.
 * id = prefix + 두 자리 순번
 */
export function polyline(prefix: string, pts: Pt[], kinds: TileKind[], last: TileId, warps: Record<TileId, TileId> = {}): TileDef[] {
  const spots: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const len = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]));
    for (let k = 1; k <= len; k++) spots.push([a[0] + ((b[0] - a[0]) * k) / len, a[1] + ((b[1] - a[1]) * k) / len]);
  }
  return chain(seq(prefix, 0, spots.length), kinds, spots, last, warps);
}

export interface Fork {
  /** 갈림길 칸의 x. 4칸 뒤(같은 방향)에서 다시 만남 */
  at: number;
  /** 위(화면 위쪽) 갈래 3칸 */
  up: TileKind[];
  /** 아래 갈래 3칸 */
  down: TileKind[];
}

/**
 * 가로 한 줄: x를 1씩 from → to. forks 자리에서 길이 위·아래 두 갈래(3칸씩)로 갈라졌다 4칸 뒤에 다시 만남.
 * 줄 칸 id = prefix + x 두 자리, 갈래 칸 id = prefix + 갈림길 x + u/d + 1~3.
 * kinds는 갈래 사이에 빠지는 칸을 뺀 줄 칸 순서대로.
 */
export function row(prefix: string, y: number, from: number, to: number, kinds: TileKind[], forks: Fork[], last: TileId, warps: Record<TileId, TileId> = {}, gap = 1.2): TileDef[] {
  const dir = Math.sign(to - from);
  const id = (x: number) => `${prefix}${String(x).padStart(2, '0')}`;
  const skip = new Set<number>();
  for (const f of forks) for (let k = 1; k <= 3; k++) skip.add(f.at + dir * k);
  const xs: number[] = [];
  for (let x = from; dir > 0 ? x <= to : x >= to; x += dir) if (!skip.has(x)) xs.push(x);
  need(id(from), kinds.length, xs.length);
  const out: TileDef[] = [];
  xs.forEach((x, i) => {
    const fork = forks.find((f) => f.at === x);
    const next = fork ? [`${id(x)}u1`, `${id(x)}d1`] : (xs[i + 1] !== undefined ? id(xs[i + 1]) : last);
    out.push(t(id(x), kinds[i], next, x, y, warps[id(x)]));
  });
  for (const f of forks) {
    const join = id(f.at + dir * 4);
    for (const [side, kinds2, dy] of [['u', f.up, -gap], ['d', f.down, gap]] as const) {
      need(`${id(f.at)}${side}`, kinds2.length, 3);
      for (let k = 1; k <= 3; k++) {
        const bid = `${id(f.at)}${side}${k}`;
        out.push(t(bid, kinds2[k - 1], k < 3 ? `${id(f.at)}${side}${k + 1}` : join, f.at + dir * k, y + dy, warps[bid]));
      }
    }
  }
  return out;
}
