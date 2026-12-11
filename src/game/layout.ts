import type { MapDef, TileId } from '../rules';

/**
 * 맵 좌표(땅 위 칸 단위) → 월드 좌표(px).
 * 원작처럼 비스듬히 내려다본 큰 맵: 세로를 눌러(squash) 그리고, 화면보다 큰 맵을 카메라가 따라다니며 보여 준다.
 * 렌더링과 분리된 순수 함수라 테스트할 수 있음.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WorldLayout {
  /** 칸 가운데 (발판 윗면) 월드 좌표 */
  pos: Record<TileId, { x: number; y: number }>;
  width: number;
  height: number;
  /** 땅 위 1칸 = 가로 px. 발판 폭도 이만큼 */
  unit: number;
  /** 세로 눌림 비율 (비스듬히 내려다본 느낌) */
  squash: number;
}

export const WORLD_UNIT = 84;
export const WORLD_SQUASH = 0.62;

/** margin = 맵 가장자리 여백(칸). 위쪽은 캐릭터 키만큼 더 둠 */
export function worldLayout(map: MapDef, unit = WORLD_UNIT, squash = WORLD_SQUASH, margin = 2.2): WorldLayout {
  const xs = map.tiles.map((t) => t.pos[0]);
  const ys = map.tiles.map((t) => t.pos[1]);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const top = margin + 1;
  const pos: WorldLayout['pos'] = {};
  for (const t of map.tiles) {
    pos[t.id] = { x: Math.round((t.pos[0] - minX + margin) * unit), y: Math.round((t.pos[1] - minY + top) * unit * squash) };
  }
  return {
    pos,
    width: Math.round((maxX - minX + margin * 2) * unit),
    height: Math.round((maxY - minY + top + margin) * unit * squash),
    unit,
    squash,
  };
}

/** 카메라 왼쪽 위(scroll)를 맵 밖이 보이지 않게 묶음. 맵이 화면보다 작은 쪽은 가운데 */
export function clampScroll(x: number, y: number, view: { w: number; h: number }, world: { width: number; height: number }): { x: number; y: number } {
  const fit = (v: number, viewLen: number, worldLen: number) => (worldLen <= viewLen ? (worldLen - viewLen) / 2 : Math.min(Math.max(v, 0), worldLen - viewLen));
  return { x: fit(x, view.w, world.width), y: fit(y, view.h, world.height) };
}

/** 월드 점을 화면 가운데에 두는 scroll (맵 밖은 안 보이게 묶음) */
export function scrollToCenter(px: number, py: number, view: { w: number; h: number }, world: { width: number; height: number }): { x: number; y: number } {
  return clampScroll(px - view.w / 2, py - view.h / 2, view, world);
}

/** 그림을 상자에 꽉 채워(넘치는 쪽은 가운데 기준으로 잘림) 놓을 때의 배율과 왼쪽 위 위치 */
export function coverFit(boxW: number, boxH: number, imgW: number, imgH: number): { scale: number; x: number; y: number } {
  const scale = Math.max(boxW / imgW, boxH / imgH);
  return { scale, x: (boxW - imgW * scale) / 2, y: (boxH - imgH * scale) / 2 };
}

/**
 * 배경 그림이 맵보다 길쭉하면(꽉 채우면 잘리는 쪽이 생기면) 맵을 그 쪽으로 넓혀 그림 전체가 보이게 함.
 * 칸은 잘리던 만큼 옮겨서 그림 위 자리(배치 안내도와 같은 좌표)는 그대로.
 */
export function fitWorldToImage(l: WorldLayout, imgW: number, imgH: number): WorldLayout {
  const f = coverFit(l.width, l.height, imgW, imgH);
  const [dx, dy] = [Math.max(0, -f.x), Math.max(0, -f.y)];
  if (dx < 1 && dy < 1) return l;
  const pos: WorldLayout['pos'] = {};
  for (const [id, p] of Object.entries(l.pos)) pos[id] = { x: Math.round(p.x + dx), y: Math.round(p.y + dy) };
  return { ...l, pos, width: Math.round(l.width + dx * 2), height: Math.round(l.height + dy * 2) };
}
