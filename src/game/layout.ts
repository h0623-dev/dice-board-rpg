import type { MapDef, TileId } from '../rules';

/**
 * 맵 좌표(가로로 긴 한 줄) → 화면 좌표.
 * 길을 몇 줄(band)로 접어 ㄹ자로 배치한다. 갈림길 구간은 자르지 않는다.
 * 렌더링과 분리된 순수 함수라 테스트할 수 있음.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoardLayout {
  pos: Record<TileId, { x: number; y: number }>;
  /** 칸 하나 크기 (정사각형 한 변) */
  tile: number;
  /** 각 줄이 차지하는 맵 x 범위 */
  bands: { from: number; to: number; reversed: boolean }[];
}

/** 갈림길(본선 밖 칸)이 차지하는 x 구간들 */
function branchSpans(map: MapDef, mainY: number): [number, number][] {
  const off = map.tiles.filter((t) => t.pos[1] !== mainY).map((t) => t.pos[0]);
  if (off.length === 0) return [];
  const xs = [...off].sort((a, b) => a - b);
  const spans: [number, number][] = [];
  let [lo, hi] = [xs[0], xs[0]];
  for (const x of xs.slice(1)) {
    if (x - hi <= 1.01) hi = x;
    else {
      spans.push([lo, hi]);
      [lo, hi] = [x, x];
    }
  }
  spans.push([lo, hi]);
  // 갈래가 시작·합류하는 본선 칸까지 같은 줄에 둔다
  return spans.map(([a, b]) => [a - 1, b + 1]);
}

/**
 * 줄을 나눌 위치 (이 x 이하가 앞줄). 갈림길 구간 안쪽은 피하고,
 * 가장 긴 줄이 가장 짧아지게, 그다음 줄 길이가 고르게 되도록 고른다.
 */
export function bandCuts(map: MapDef, bands: number): number[] {
  const mainY = map.tiles.find((t) => t.id === map.start)!.pos[1];
  const spans = branchSpans(map, mainY);
  const xs = map.tiles.map((t) => t.pos[0]);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const inside = (x: number) => spans.some(([a, b]) => x >= a && x < b);
  const candidates = [...new Set(map.tiles.filter((t) => t.pos[1] === mainY && !inside(t.pos[0]) && t.pos[0] < maxX).map((t) => t.pos[0]))].sort((a, b) => a - b);

  let best: { cuts: number[]; score: [number, number] } | null = null;
  const search = (from: number, cuts: number[]) => {
    if (cuts.length === bands - 1) {
      const edges = [minX - 1, ...cuts, maxX];
      const lengths = edges.slice(1).map((to, i) => to - (edges[i] + 1));
      const score: [number, number] = [Math.max(...lengths), lengths.reduce((s, l) => s + l * l, 0)];
      if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && score[1] < best.score[1])) best = { cuts: [...cuts], score };
      return;
    }
    for (let i = from; i < candidates.length; i++) search(i + 1, [...cuts, candidates[i]]);
  };
  search(0, []);
  return best ? (best as { cuts: number[] }).cuts : [];
}

export function layoutBoard(map: MapDef, area: Rect, bandCount = 3): BoardLayout {
  const xs = map.tiles.map((t) => t.pos[0]);
  const ys = map.tiles.map((t) => t.pos[1]);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const cuts = bandCuts(map, bandCount);
  const edges = [minX - 1, ...cuts, maxX];
  const bands = edges.slice(1).map((to, i) => ({ from: edges[i] + 1, to, reversed: i % 2 === 1 }));
  // 가장 긴 줄에 맞춰 칸 간격을 정해 모든 줄이 같은 간격
  const span = Math.max(...bands.map((b) => b.to - b.from), 1);
  const bandH = area.h / bands.length;
  const margin = 40;
  const colW = (area.w - margin * 2) / span;
  const laneH = Math.min(bandH / (maxY - minY + 1), colW * 1.1);
  // 옆 칸과는 20%, 갈림길 위아래 칸과는 14% 이상 띄움
  const tile = Math.floor(Math.min(colW * 0.8, laneH * 0.86));

  const pos: BoardLayout['pos'] = {};
  for (const t of map.tiles) {
    const [x, y] = t.pos;
    const bi = bands.findIndex((b) => x <= b.to + 0.001);
    const b = bands[bi];
    // 거꾸로 가는 줄은 오른쪽 끝에서 시작해 앞줄 끝과 위아래로 이어짐
    const local = b.reversed ? span - (x - b.from) : x - b.from;
    pos[t.id] = {
      x: Math.round(area.x + margin + local * colW),
      y: Math.round(area.y + bandH * bi + bandH / 2 + (y - (minY + maxY) / 2) * laneH),
    };
  }
  return { pos, tile, bands };
}

/**
 * 줄 수를 바꿔 보며 칸이 가장 크게 그려지는 배치 (휴대폰에서 누르기 쉽게).
 * 줄이 바뀌는 곳이 위아래로 곧게 이어지는(ㄹ자) 배치만 고른다.
 */
export function bestLayout(map: MapDef, area: Rect, tries: number[] = [2, 3, 4, 5]): BoardLayout {
  const mainY = map.tiles.find((t) => t.id === map.start)!.pos[1];
  const at = new Map(map.tiles.filter((t) => t.pos[1] === mainY).map((t) => [t.pos[0], t.id]));
  let best: BoardLayout | null = null;
  for (const n of tries) {
    const l = layoutBoard(map, area, n);
    if (l.bands.length !== n) continue;
    const straight = l.bands.slice(0, -1).every((b) => {
      const [end, next] = [at.get(b.to), at.get(b.to + 1)];
      return end && next && Math.abs(l.pos[end].x - l.pos[next].x) <= l.tile * 1.5;
    });
    if (straight && (!best || l.tile > best.tile)) best = l;
  }
  return best ?? layoutBoard(map, area);
}
