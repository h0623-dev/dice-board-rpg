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
  /** 맵 판: 아래 칸이 접혔을 때 보이는 자리 (아래 한 줄 알림 포함). 창과 이름표는 여기에 맞춤 */
  board: Rect;
  /** 엄지가 닿는 아래: 접힌 칸 (내 체스맨, 손패) */
  dock: Rect;
  /** 플레이어 칩 한 줄에 놓는 수 */
  playerCols: number;
}

export const TOP_H = 64;
export const PLAYER_ROW_H = 66;
/** 아래 칸: 고를 것이 없으면 이 한 줄로 접히고, 고를 것이 생기면 필요한 만큼만 올라옴 [제안 2026-12-31] */
export const DOCK_MIN = 92;
export const DOCK_MAX = 520;

/** 세로 화면을 위에서부터 나눔. 남는 높이는 모두 판에 */
export function portraitLayout(height: number, players: number, width = GAME_W): PortraitLayout {
  const m = 6;
  const rows = players > 4 ? 2 : 1;
  const playerCols = Math.ceil(players / rows);
  const top: Rect = { x: 0, y: 0, w: width, h: TOP_H };
  const pl: Rect = { x: m, y: TOP_H, w: width - m * 2, h: rows * PLAYER_ROW_H };
  const dock: Rect = { x: 0, y: height - DOCK_MIN, w: width, h: DOCK_MIN };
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
    drum: at(board.w - 84 - 70, bottom - 84 - 70, 140, 140),
    mini: at(8, miniY, MINI_W, MINI_H),
    zoom: at(8, miniY - 52, 112, 44),
    reach: at(128, miniY - 52, 136, 44),
    next: at(272, miniY - 52, 136, 44),
  };
}

/**
 * 무대 자리 (가로 720, 가운데가 0,0). 위에서부터: 제목 띠 → 양쪽 점수 → 발판 위 인물 → 이름표 → 주사위 → 굴리기 북.
 * 무대 높이는 STAGE_MIN ~ STAGE_MAX: 길쭉한 휴대폰이면 인물이 커지고 사이가 벌어짐. 화면이 더 낮으면 통째로 줄여 넣음
 */
export const STAGE_MIN = 1160;
export const STAGE_MAX = 1480;

export interface StageSpots {
  h: number;
  titleY: number;
  scoreY: number;
  /** 발판 윗면 가운데 = 인물 발 */
  floorY: number;
  /** 대표 인물의 키 (그림 칸 높이). 방향 문서의 합격 기준: 전투 화면 높이의 25% 이상 */
  heroH: number;
  mateH: number;
  /** 인물 가슴 높이 (맞는 자리) */
  chestY: number;
  diceY: number;
  /** 카드를 썼다는 알림 글: 점수 바로 아래 가운데 (주사위와 굴리기 북을 가리지 않게) */
  cueY: number;
  /** 결과 글: 주사위 두 줄 바로 아래 */
  sayY: number;
  /** 굴리기 북: 엄지가 닿는 맨 아래 가운데 */
  rollY: number;
}

/** 무대가 들어갈 높이에 맞춘 자리 */
export function stageSpots(room: number): StageSpots {
  const h = Math.max(STAGE_MIN, Math.min(STAGE_MAX, room));
  const more = h - STAGE_MIN;
  const heroH = 384 + more * 0.24;
  const floorY = 70 + more * 0.08;
  return {
    h,
    titleY: -532 - more * 0.48,
    scoreY: -416 - more * 0.4,
    floorY,
    heroH,
    mateH: heroH * 0.68,
    chestY: floorY - heroH * 0.46,
    diceY: 276 + more * 0.12,
    cueY: -292 - more * 0.4,
    sayY: 440 + more * 0.225,
    rollY: 492 + more * 0.36,
  };
}

/** 한 줄에 주사위 3개 (팬 리메이크 영상과 같은 배치) */
export const PER_ROW = 3;
/** 주사위 크기: 여섯 개까지는 크게, 더 많으면 세 줄이 들어가게 */
export const dieSize = (n: number): number => (n > PER_ROW * 2 ? 66 : 92);

/**
 * 처음 화면 자리 [제안 2026-12-31]: 큰 단추는 「시작하기」 하나. 그 아래 나란한 단추 둘, 맨 아래 줄에 나머지 다섯.
 * 가운데 그림을 가리지 않게 모두 아래쪽에 모음 (엄지 자리)
 */
export const NAV_H = 126;
export const TIP_H = 62;
export const PAIR_H = 82;
export const GO_H = 128;

export interface TitleSpots {
  nav: number;
  tip: number;
  pair: number;
  go: number;
  /** 때에 따라 나오는 한 줄 (이어 하기 · 배우기 · 돌아보기) */
  strip: number;
}

export function titleSpots(height: number): TitleSpots {
  const nav = height - NAV_H;
  const tip = nav - TIP_H;
  const pair = tip - PAIR_H - 8;
  const go = pair - GO_H - 22;
  return { nav, tip, pair, go, strip: go - 80 };
}

/**
 * 결과 화면 자리 [제안 2026-12-31]. 위에서부터: 큰 글 → 시상대 → 순위 줄 → 등유·안내 글 → 큰 단추 둘 → 작은 단추 줄.
 * 시상대가 남는 높이를 모두 씀
 */
export interface ResultSpots {
  head: number;
  sub: number;
  /** 시상대 자리의 위쪽 끝과 바닥 */
  stage: number;
  floor: number;
  /** 봇의 한마디 */
  bye: number;
  /** 첫 순위 줄의 위쪽 끝 */
  rows: number;
  rowH: number;
  /** 연전 표 */
  series: number;
  note: number;
  note2: number;
  main: number;
  minor: number;
}

export const RESULT_MAIN_H = 84;
export const RESULT_MINOR_H = 56;

export function resultSpots(H: number, players: number, series: boolean): ResultSpots {
  const rowH = players > 4 ? 46 : 54;
  const minor = H - RESULT_MINOR_H - 16;
  const main = minor - RESULT_MAIN_H - 16;
  const note2 = main - 28;
  const note = note2 - 32;
  const last = series ? note - 74 : note - 26;
  const rows = last - players * rowH;
  const bye = rows - 34;
  const floor = bye - 82;
  // 시상대 자리는 잠깐 뜨는 알림 줄(「다음 칭호」 등) 아래부터. 줄이 아주 많은 판만 인물 키를 지키려고 조금 올라감
  const stage = Math.min(TOP_H + 226, floor - 304);
  return { head: TOP_H + 70, sub: TOP_H + 134, stage, floor, bye, rows, rowH, series: note - 44, note, note2, main, minor };
}

/** 대기방 자리 [제안 2026-12-31]: 맵 그림 → 내 기사단 → 다른 자리(두 줄로) → 룰 칸 여섯 → 전투 시작 */
export interface LobbySpots {
  map: { y: number; h: number };
  mine: { y: number; h: number };
  /** 다른 자리 여섯 칸: 가로 2 × 세로 3 */
  seats: { y: number; h: number };
  rules: number;
  warn: number;
  start: number;
}

export const LOBBY_GAP = 8;
export const RULE_H = 64;

export function lobbySpots(H: number): LobbySpots {
  const more = Math.max(0, H - 1280);
  const map = { y: 76, h: Math.round(286 + more * 0.56) };
  const mine = { y: map.y + map.h + 12, h: Math.round(226 + more * 0.2) };
  const seats = { y: mine.y + mine.h + 38, h: Math.round(108 + more * 0.06) };
  const rules = seats.y + seats.h * 3 + LOBBY_GAP * 2 + 12;
  return { map, mine, seats, rules, warn: H - 118, start: H - 100 };
}

/** 온라인 방 [제안 2026-12-31]: 맵 → 내 기사단 → 다른 자리(두 칸씩 rows줄) → 채팅 → 큰 단추 하나 */
export function roomSpots(H: number, rows: number): { map: { y: number; h: number }; mine: { y: number; h: number }; seats: { y: number; h: number }; chat: { y: number; h: number }; input: number; start: number } {
  const more = Math.max(0, H - 1280);
  const map = { y: 76, h: Math.round(212 + more * 0.3) };
  const mine = { y: map.y + map.h + 10, h: Math.round(206 + more * 0.12) };
  const seats = { y: mine.y + mine.h + 10, h: Math.round(94 + more * 0.05) };
  const input = H - 164;
  const top = seats.y + rows * (seats.h + LOBBY_GAP) + 4;
  return { map, mine, seats, chat: { y: top, h: input - 8 - top }, input, start: H - 98 };
}

/**
 * 원정길 지도 [제안 2026-12-31]: 세로 그림(2:3) 위 열두 구간의 자리 (가로·세로 0~1, 아래 국경에서 위 첫 등불 탑까지).
 * 그림도 이 자리에 맞춰 그림 (`npm run map-guide -- journey`)
 */
export const TRAIL_SPOTS: readonly [number, number][] = [
  [0.3, 0.91], [0.52, 0.86], [0.72, 0.8], [0.54, 0.73], [0.35, 0.69], [0.26, 0.57],
  [0.5, 0.52], [0.73, 0.485], [0.64, 0.38], [0.42, 0.36], [0.33, 0.26], [0.52, 0.15],
];

/** 원정길 화면: 지도가 보이는 창과 지도 크기. 지도는 창보다 길어 위아래로 밀어 봄 */
export function trailLayout(H: number, W = GAME_W): { top: number; view: number; foot: number; mapW: number; mapH: number; cropX: number } {
  const top = 84;
  const foot = 186;
  const view = H - top - foot;
  const mapH = Math.max(Math.round(view * 1.45), Math.ceil(W / (2 / 3)));
  const mapW = Math.round((mapH * 864) / 1536);
  return { top, view, foot, mapW, mapH, cropX: Math.round((mapW - W) / 2) };
}

/** 구간 자리 (지도 왼쪽 위 기준, 화면 너비 안) */
export function trailSpot(i: number, t: ReturnType<typeof trailLayout>): { x: number; y: number } {
  const [u, v] = TRAIL_SPOTS[i];
  return { x: Math.round(u * t.mapW - t.cropX), y: Math.round(v * t.mapH) };
}
