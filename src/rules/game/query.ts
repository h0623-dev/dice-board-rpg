import { chessman } from '../data/chessmen';
import { item } from '../data/items';
import { keeper as keeperDef } from '../data/keepers';
import { distanceToGoal, isGate, tile, tilesAhead, type TileId } from '../map';
import { TILE_NAMES, type TileKind } from '../tiles';
import type { ItemId } from '../types';
import type { GameState, KeeperOnBoard, MemberState, UnitState } from './state';
import { hasPlayerEffect, hasUnitEffect } from './stats';

/** 그림자 표식으로 바뀐 칸은 바뀐 종류로 */
export function kindAt(s: GameState, id: TileId): TileKind {
  return s.overrides[id] ?? tile(s.map, id).kind;
}

export function unitById(s: GameState, id: string): UnitState {
  const u = s.units.find((x) => x.id === id);
  if (!u) throw new Error(`없는 유닛: ${id}`);
  return u;
}

export function memberOf(u: UnitState, chessmanId: string): MemberState {
  const m = u.members.find((x) => x.chessman === chessmanId);
  if (!m) throw new Error(`${u.id}에 ${chessmanId}가 없습니다`);
  return m;
}

export function keeperAt(s: GameState, id: TileId): KeeperOnBoard | undefined {
  return s.keepers.find((k) => k.tile === id);
}

export function unitsAt(s: GameState, id: TileId): UnitState[] {
  return s.units.filter((u) => u.tile === id);
}

export function unitsOf(s: GameState, player: number): UnitState[] {
  return s.units.filter((u) => u.owner === player);
}

/** u가 at 칸에 멈추면 싸우게 되는 상대: 무조건 싸울 상대(있으면 그 하나) 아니면 골라서 싸울 수 있는 상대들 */
export function strikes(s: GameState, u: UnitState, at: TileId): { forced: UnitState | null; optional: UnitState[] } {
  // [제안] 출발 칸에서는 전투 없음. 전투 없음 방: 상대 유닛과는 결투장·약탈자라도 싸우지 않음
  if (at === s.map.start || s.noBattle) return { forced: null, optional: [] };
  const others = unitsAt(s, at).filter((o) => o.id !== u.id && !allied(s, o.owner, u.owner));
  const truce = (pid: number) => hasPlayerEffect(s.players[pid], 'truce');
  const myTruce = truce(u.owner);
  const raider = hasUnitEffect(u, 'raider');
  const arena = kindAt(s, at) === 'arena';
  // 무조건 전투: 약탈자·문지기(휴전 무시) / 결투장(휴전이면 무시) [원작]
  const forced = others.find((o) => raider || hasUnitEffect(o, 'gatekeeper') || (arena && !myTruce && !truce(o.owner)));
  return { forced: forced ?? null, optional: forced ? [] : others.filter((o) => !myTruce && !truce(o.owner)) };
}

export function currentPlayer(s: GameState): number {
  return s.order[s.turn.index];
}

export function allied(s: GameState, a: number, b: number): boolean {
  return s.players[a].alliance === s.players[b].alliance;
}

export function unitLabel(s: GameState, u: UnitState): string {
  const owner = s.players[u.owner].name;
  if (u.members.length === 1) return `${owner}의 ${chessman(u.members[0].chessman).name}`;
  const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
  return `${owner}의 ${chessman(lead.chessman).name} 팀`;
}

export function keeperLabel(k: KeeperOnBoard): string {
  const d = keeperDef(k.keeper);
  return `그림자 군단 ${d.name}(방어 ${d.defense})`;
}

/** 칸 이름표: 칸 기호(c12) 대신 칸 이름과 도착까지 남은 칸 수 (「보물상자 (남은 12칸)」) [개선] */
export function tileLabel(s: GameState, id: TileId): string {
  return `${TILE_NAMES[kindAt(s, id)]} (남은 ${distanceToGoal(s.map, id)}칸)`;
}

/** 칸 자리만 짧게 (「남은 12칸」, 도착이면 「도착」) */
export function tilePlace(s: GameState, id: TileId): string {
  const d = distanceToGoal(s.map, id);
  return d === 0 ? '도착' : `남은 ${d}칸`;
}

export function itemName(id: ItemId): string {
  return item(id).name;
}

/** 유닛의 남은 거리 (도착 칸까지 최단) */
export function unitDistance(s: GameState, u: UnitState): number {
  return distanceToGoal(s.map, u.tile);
}

/** 플레이어의 가장 앞선 유닛 거리 */
export function playerDistance(s: GameState, player: number): number {
  return Math.min(...unitsOf(s, player).map((u) => unitDistance(s, u)));
}

/**
 * 결과 창에 세울 대표 체스맨 [제안 2026-12-18]: 그 플레이어에서 가장 앞선(도착한) 유닛의 공격 자리 체스맨.
 * 거리가 같으면 먼저 낸 유닛. 유닛이 없으면 null
 */
export function championChessman(s: GameState, player: number): string | null {
  const units = unitsOf(s, player);
  if (!units.length) return null;
  const best = units.reduce((a, b) => (unitDistance(s, b) < unitDistance(s, a) ? b : a));
  const lead = best.members.find((m) => m.slot === 'attack') ?? best.members[0];
  return lead?.chessman ?? null;
}

/**
 * 매설 화약·소집령을 놓을 수 있는 칸 [제안]
 * 앞 1~6칸 중 아무도 없고 수문장·폭탄이 없는 칸. 출발·도착·관문 칸은 제외.
 */
export function placementTiles(s: GameState, u: UnitState): TileId[] {
  return tilesAhead(s.map, u.tile, 6).filter((id) => {
    const k = kindAt(s, id);
    if (k === 'start' || k === 'goal' || isGate(k)) return false;
    return unitsAt(s, id).length === 0 && !keeperAt(s, id) && !s.bombs.includes(id);
  });
}

/** 뒤로 갈 수 있는 최대 칸 수 (지나온 길) */
export function backSteps(u: UnitState): number {
  return u.trail.length - 1;
}

export interface BranchPreview {
  /** 그 길로 가면 멈출 칸 */
  tile: TileId;
  /** 몇 칸째에 멈추나 */
  steps: number;
  /** 멈추는 까닭: 걸음이 다 됨 · 도착 · 수문장 · 또 갈림길 · 길 끝 · 약탈자(상대를 만남) */
  stop: 'done' | 'goal' | 'keeper' | 'fork' | 'end' | 'raid';
}

/** 걸음이 남아도 이 칸에서 멈추는 까닭 (엔진의 걸음 규칙과 같게) */
export function halts(s: GameState, u: UnitState, id: TileId): 'goal' | 'keeper' | 'raid' | null {
  if (keeperAt(s, id)) return 'keeper';
  if (kindAt(s, id) === 'goal') return 'goal';
  if (hasUnitEffect(u, 'raider') && id !== s.map.start && unitsAt(s, id).some((o) => o.id !== u.id && !allied(s, o.owner, u.owner))) return 'raid';
  return null;
}

/** 갈림길 미리보기 [제안 2026-12-17]: 지금 남은 걸음으로 option 쪽을 고르면 어디서 멈추나 (엔진의 걸음 규칙과 같게, 칸 효과 전까지) */
export function branchPreview(s: GameState, option: TileId): BranchPreview | null {
  const m = s.motion;
  const p = s.pending;
  if (!m || p.kind !== 'branch' || !p.options.includes(option)) return null;
  const u = unitById(s, m.unit);
  let at = option;
  let steps = 1;
  let left = m.remaining - 1;
  let why = halts(s, u, at);
  while (!why && left > 0) {
    const t = tile(s.map, at);
    if (t.next.length === 0) return { tile: at, steps, stop: 'end' };
    if (t.next.length > 1) return { tile: at, steps, stop: 'fork' };
    at = t.next[0];
    steps += 1;
    left -= 1;
    why = halts(s, u, at);
  }
  return { tile: at, steps, stop: why ?? 'done' };
}

/** 이 맵의 칸 안내 [제안 2026-12-17]: 지금 판에 있는 칸 종류마다 개수 (출발·도착 먼저, 그다음 많은 순, 빈 칸·장식 칸 빼고) */
export function tileLegend(s: GameState): { kind: TileKind; count: number }[] {
  const n = new Map<TileKind, number>();
  for (const t of s.map.tiles) {
    const k = kindAt(s, t.id);
    if (k === 'empty' || k === 'deco') continue;
    n.set(k, (n.get(k) ?? 0) + 1);
  }
  const head = (k: TileKind) => (k === 'start' ? 0 : k === 'goal' ? 1 : 2);
  return [...n.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => head(a.kind) - head(b.kind) || b.count - a.count || a.kind.localeCompare(b.kind));
}
