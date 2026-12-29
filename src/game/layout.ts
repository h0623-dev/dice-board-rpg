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

// ─── 모바일 세로 화면 배치 ─────────────────────────────

/** 세로 화면 기준 너비. 높이는 휴대폰 비율에 맞춰 GAME_H_MIN ~ GAME_H_MAX 사이 (길쭉한 폰은 판이 더 길어짐) */
export const GAME_W = 720;
export const GAME_H_MIN = 1280;
export const GAME_H_MAX = 1600;

/** 창 크기로 게임 높이를 정함. 가로로 넓은 창(PC 브라우저)은 기본 1280 */
export function gameHeight(viewW: number, viewH: number): number {
  if (!(viewW > 0 && viewH > 0) || viewH <= viewW) return GAME_H_MIN;
  return Math.round(Math.min(GAME_H_MAX, Math.max(GAME_H_MIN, (GAME_W * viewH) / viewW)));
}

export interface PortraitLayout {
  /** 맨 위: 처음으로 · 차례 표시 · 메뉴 */
  top: Rect;
  /** 플레이어 진행도 칩 (4명이면 한 줄, 5명 이상이면 두 줄) */
  players: Rect;
  /** 맵 판 (아래 한 줄 알림 포함) */
  board: Rect;
  /** 엄지가 닿는 아래: 내 체스맨, 손패, 안내, 행동 단추 */
  dock: Rect;
  /** 플레이어 칩 한 줄에 놓는 수 */
  playerCols: number;
}

export const TOP_H = 64;
export const PLAYER_ROW_H = 66;
export const DOCK_H = 440;

/** 세로 화면을 위에서부터 나눔. 남는 높이는 모두 판에 */
export function portraitLayout(height: number, players: number, width = GAME_W): PortraitLayout {
  const m = 6;
  const rows = players > 4 ? 2 : 1;
  const playerCols = Math.ceil(players / rows);
  const top: Rect = { x: 0, y: 0, w: width, h: TOP_H };
  const pl: Rect = { x: m, y: TOP_H, w: width - m * 2, h: rows * PLAYER_ROW_H };
  const dock: Rect = { x: 0, y: height - DOCK_H, w: width, h: DOCK_H };
  const boardY = pl.y + pl.h + 4;
  const board: Rect = { x: 0, y: boardY, w: width, h: dock.y - boardY };
  return { top, players: pl, board, dock, playerCols };
}

/** 판 맨 아래 한 줄 알림 높이 */
export const TICKER_H = 40;
/** 전체 지도 상자 크기 */
export const MINI_W = 184;
export const MINI_H = 116;

export interface ThumbLayout {
  /** 둥근 굴리기 북 (가운데가 북 한가운데) */
  drum: Rect;
  /** 전체 지도 */
  mini: Rect;
  /** 전체 지도 위 단추 줄: 전체 보기 · 닿는 칸 보기 · 다른 말 보기 */
  zoom: Rect;
  reach: Rect;
  next: Rect;
}

/** 판 아래 양쪽 구석: 굴리기 북은 엄지 쪽(처음에는 오른쪽), 전체 지도와 보기 단추는 반대쪽. left면 통째로 좌우를 바꿈 */
export function thumbLayout(board: Rect, left: boolean): ThumbLayout {
  const bottom = board.y + board.h - TICKER_H;
  const at = (x: number, y: number, w: number, h: number): Rect => ({ x: left ? board.x + board.w - x - w : board.x + x, y, w, h });
  const miniY = bottom - MINI_H - 8;
  return {
    drum: at(board.w - 74 - 60, bottom - 70 - 60, 120, 120),
    mini: at(8, miniY, MINI_W, MINI_H),
    zoom: at(8, miniY - 52, 112, 44),
    reach: at(128, miniY - 52, 136, 44),
    next: at(272, miniY - 52, 136, 44),
  };
}
