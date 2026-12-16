import type { KeeperDef } from './data/keepers';
import type { TileKind } from './tiles';
import type { Attribute } from './types';

export type TileId = string;

export interface TileDef {
  id: TileId;
  kind: TileKind;
  /** 앞으로 갈 수 있는 칸. 2개 이상이면 갈림길(이동 중 선택) [원작] */
  next: TileId[];
  /** 관문 칸의 도착 칸. 초록·황색은 서로를 가리키고(양방향), 파랑은 한쪽만 가리킴(단방향) [원작] */
  warpTo?: TileId;
  /** 화면 배치용 좌표 (칸 단위) */
  pos: [number, number];
}

export interface MapDef {
  id: string;
  name: string;
  /** 판당 기본 GP [원작 구조] */
  baseGp: number;
  /** 시작 맵 속성 (보통 무속성) */
  attribute: Attribute;
  start: TileId;
  tiles: TileDef[];
  /** 처음부터 서 있는 수문장 */
  keepers: { tile: TileId; keeper: KeeperDef['id'] }[];
}

interface MapIndex {
  byId: Map<TileId, TileDef>;
  /** 도착 칸까지 남은 최단 칸 수 (관문 제외) */
  distance: Map<TileId, number>;
}

const cache = new WeakMap<MapDef, MapIndex>();

function index(map: MapDef): MapIndex {
  let idx = cache.get(map);
  if (idx) return idx;
  const byId = new Map(map.tiles.map((t) => [t.id, t]));
  const prev = new Map<TileId, TileId[]>();
  for (const t of map.tiles) {
    for (const n of t.next) prev.set(n, [...(prev.get(n) ?? []), t.id]);
  }
  const distance = new Map<TileId, number>();
  const queue: TileId[] = [];
  for (const t of map.tiles) {
    if (t.kind === 'goal') {
      distance.set(t.id, 0);
      queue.push(t.id);
    }
  }
  while (queue.length > 0) {
    const id = queue.shift()!;
    const d = distance.get(id)!;
    for (const p of prev.get(id) ?? []) {
      if (!distance.has(p)) {
        distance.set(p, d + 1);
        queue.push(p);
      }
    }
  }
  idx = { byId, distance };
  cache.set(map, idx);
  return idx;
}

export function tile(map: MapDef, id: TileId): TileDef {
  const t = index(map).byId.get(id);
  if (!t) throw new Error(`없는 칸: ${id}`);
  return t;
}

export function hasTile(map: MapDef, id: TileId): boolean {
  return index(map).byId.has(id);
}

/** 도착 칸까지 남은 최단 칸 수. 갈 수 없으면 Infinity */
export function distanceToGoal(map: MapDef, id: TileId): number {
  return index(map).distance.get(id) ?? Infinity;
}

/** from에서 앞으로 1~maxSteps칸 안에 있는 칸 (갈림길 양쪽 모두, 가까운 순) */
export function tilesAhead(map: MapDef, from: TileId, maxSteps: number): TileId[] {
  const seen = new Set<TileId>([from]);
  const result: TileId[] = [];
  let frontier = [from];
  for (let step = 1; step <= maxSteps; step++) {
    const nextFrontier: TileId[] = [];
    for (const id of frontier) {
      for (const n of tile(map, id).next) {
        if (seen.has(n)) continue;
        seen.add(n);
        result.push(n);
        nextFrontier.push(n);
      }
    }
    frontier = nextFrontier;
  }
  return result;
}

const GATES: readonly TileKind[] = ['gate-green', 'gate-yellow', 'gate-blue'];

export function isGate(kind: TileKind): boolean {
  return GATES.includes(kind);
}

/** 맵 데이터 검사. 문제가 없으면 빈 배열 */
export function validateMap(map: MapDef): string[] {
  const errors: string[] = [];
  const ids = new Set<TileId>();
  for (const t of map.tiles) {
    if (ids.has(t.id)) errors.push(`칸 id 중복: ${t.id}`);
    ids.add(t.id);
  }
  const starts = map.tiles.filter((t) => t.kind === 'start');
  if (starts.length !== 1) errors.push('출발 칸은 1개여야 합니다');
  if (!ids.has(map.start) || starts[0]?.id !== map.start) errors.push('start가 출발 칸을 가리키지 않습니다');
  if (!map.tiles.some((t) => t.kind === 'goal')) errors.push('도착 칸이 없습니다');
  for (const t of map.tiles) {
    for (const n of t.next) if (!ids.has(n)) errors.push(`${t.id}: 없는 다음 칸 ${n}`);
    if (t.kind === 'goal' && t.next.length > 0) errors.push(`${t.id}: 도착 칸 뒤에 칸이 있습니다`);
    if (t.kind !== 'goal' && t.next.length === 0) errors.push(`${t.id}: 막다른 칸입니다`);
    if (isGate(t.kind)) {
      if (!t.warpTo || !ids.has(t.warpTo)) {
        errors.push(`${t.id}: 관문 도착 칸이 없습니다`);
      } else if (t.kind !== 'gate-blue') {
        const pair = map.tiles.find((x) => x.id === t.warpTo);
        if (pair?.kind !== t.kind || pair.warpTo !== t.id) errors.push(`${t.id}: 양방향 관문의 짝이 맞지 않습니다`);
      }
    } else if (t.warpTo) {
      errors.push(`${t.id}: 관문이 아닌데 도착 칸이 있습니다`);
    }
  }
  if (errors.length === 0) {
    for (const t of map.tiles) {
      if (distanceToGoal(map, t.id) === Infinity) errors.push(`${t.id}: 도착 칸으로 갈 수 없습니다`);
    }
    for (const k of map.keepers) {
      if (!ids.has(k.tile)) errors.push(`수문장 위치가 없는 칸: ${k.tile}`);
    }
  }
  return errors;
}

export interface MapOverview {
  /** 칸 수 (출발·도착 포함) */
  tiles: number;
  /** 출발에서 도착까지 가장 짧은 칸 수 (관문 빼고) */
  shortest: number;
  /** 도착 칸 수 */
  goals: number;
  /** 갈림길 (앞길이 둘 이상인 칸) */
  forks: number;
  /** 관문 칸 */
  gates: number;
  /** 처음부터 서 있는 수문장 */
  keepers: number;
}

/** 맵 미리보기 [제안 2026-12-17]: 대기방에서 고른 맵을 한눈에 */
export function mapOverview(map: MapDef): MapOverview {
  return {
    tiles: map.tiles.length,
    shortest: distanceToGoal(map, map.start),
    goals: map.tiles.filter((t) => t.kind === 'goal').length,
    forks: map.tiles.filter((t) => t.next.length > 1).length,
    gates: map.tiles.filter((t) => t.warpTo !== undefined).length,
    keepers: map.keepers.length,
  };
}
