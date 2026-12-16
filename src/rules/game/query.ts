import { chessman } from '../data/chessmen';
import { item } from '../data/items';
import { keeper as keeperDef } from '../data/keepers';
import { distanceToGoal, isGate, tile, tilesAhead, type TileId } from '../map';
import { TILE_NAMES, type TileKind } from '../tiles';
import type { ItemId } from '../types';
import type { GameState, KeeperOnBoard, MemberState, UnitState } from './state';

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
