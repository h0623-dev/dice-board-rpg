import { summonCost, withinCap } from './cost';
import { CHESSMEN, chessman } from './data/chessmen';
import { ITEM_IDS, MANNER_BANNED, MAX_HAND, START_HAND } from './data/items';
import { MAPS, mapById } from './data/maps';
import type { GameConfig, UnitConfig } from './game/setup';
import { MAX_PLAYERS, MIN_PLAYERS } from './game/setup';
import { Rng } from './rng';
import { MAX_DEPLOY, MAX_TEAM_SIZE, validateTeam } from './team';
import type { ChessmanDef, ItemId, Slot } from './types';

/**
 * 대기방 [원작 화면 흐름: 대기방에서 플레이어·체스맨 편성 → 시작]
 * 방 설정(맵·소환수치 상한·룰)과 자리 8칸(사람·봇·빈 자리, 각자 편성)을 게임 설정으로 바꾼다.
 */

export type SeatKind = 'human' | 'bot' | 'empty';

export interface Seat {
  kind: SeatKind;
  name: string;
  units: UnitConfig[];
}

export type RulePreset = 'standard' | 'manner' | 'chaos';

/** 룰 프리셋 [개선: 원작의 비공식 매너전 문화를 공식 옵션으로] (기획서 14절) */
export const RULE_PRESETS: Record<RulePreset, { name: string; summary: string; itemPool: readonly ItemId[]; startHand: number }> = {
  standard: { name: '정식전', summary: '카드 21종 모두, 시작 손패 3장', itemPool: ITEM_IDS, startHand: START_HAND },
  manner: { name: '매너전', summary: '방해 카드 8종(연막·보급로 차단·화약·소집령·표식) 빼고 시작 3장', itemPool: ITEM_IDS.filter((i) => !MANNER_BANNED.includes(i)), startHand: START_HAND },
  chaos: { name: '막템전', summary: '카드 21종 모두, 시작 손패 5장', itemPool: ITEM_IDS, startHand: MAX_HAND },
};

export const RULE_ORDER: readonly RulePreset[] = ['standard', 'manner', 'chaos'];

/** 소환수치 상한 (체스맨 1장당) [원작 문화 100·120·150] + 200·무제한. null = 무제한 */
export const SUMMON_CAPS: readonly (number | null)[] = [100, 120, 150, 200, null];

export interface RoomSettings {
  mapId: string;
  summonCap: number | null;
  rule: RulePreset;
}

export const DEFAULT_ROOM: RoomSettings = { mapId: MAPS[0].id, summonCap: null, rule: 'standard' };

/** 자리별 기본 이름 */
export const SEAT_NAMES = ['아린', '보람', '세온', '도윤', '하늘', '미루', '다온', '이솔'];

/** 상한 안에 드는 체스맨 (소환수치 낮은 순) */
export function eligibleChessmen(cap: number | null): ChessmanDef[] {
  return CHESSMEN.filter((c) => withinCap(c, cap)).sort((a, b) => summonCost(a) - summonCost(b));
}

const SLOT_ORDER: readonly Slot[] = ['attack', 'defense', 'intellect'];

/** 팀 모양 (팀마다 인원). 원작에서 흔한 3+1, 2+2, 2+1+1 등 */
const SHAPES: readonly number[][] = [[3, 1], [2, 2], [2, 1, 1], [3], [2, 1], [1, 1, 1, 1], [3, 1], [2, 2]];

/** 뽑은 체스맨에게 자리 배정: 공격이 가장 높은 사람이 공격, 남은 사람 중 방어가 가장 높은 사람이 방어, 나머지 지력 */
function assignSlots(members: ChessmanDef[]): { chessman: string; slot: Slot }[] {
  if (members.length === 1) return [{ chessman: members[0].id, slot: 'attack' }];
  const rest = [...members];
  const take = (score: (c: ChessmanDef) => number) => {
    let best = 0;
    rest.forEach((c, i) => score(c) > score(rest[best]) && (best = i));
    return rest.splice(best, 1)[0];
  };
  const out = [{ chessman: take((c) => c.attack * 10 - c.defense).id, slot: 'attack' as Slot }];
  out.push({ chessman: take((c) => c.defense * 10 - c.intellect).id, slot: 'defense' });
  if (rest.length) out.push({ chessman: rest[0].id, slot: 'intellect' });
  return out;
}

/** 자동 편성: 상한 안의 체스맨을 무작위로 골라 최대 4장, 팀으로 묶어 자리까지 정함 */
export function autoFormation(rng: Rng, cap: number | null): UnitConfig[] {
  const pool = eligibleChessmen(cap);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const shape = SHAPES[rng.int(0, SHAPES.length - 1)];
  const units: UnitConfig[] = [];
  let k = 0;
  for (const size of shape) {
    const n = Math.min(size, pool.length - k);
    if (n <= 0) break;
    units.push({ members: assignSlots(pool.slice(k, k + n)) });
    k += n;
  }
  return units;
}

/** 편성 합계 소환수치 */
export function formationCost(units: readonly UnitConfig[]): number {
  return units.reduce((sum, u) => sum + u.members.reduce((s, m) => s + summonCost(chessman(m.chessman)), 0), 0);
}

/** 편성 검사: 1~4장, 같은 체스맨 1장, 팀 1~3명과 자리 규칙, 소환수치 상한 [원작] */
export function formationProblems(units: readonly UnitConfig[], cap: number | null): string[] {
  const problems: string[] = [];
  const ids = units.flatMap((u) => u.members.map((m) => m.chessman));
  if (ids.length === 0) problems.push('체스맨을 1장 이상 넣어야 합니다');
  if (ids.length > MAX_DEPLOY) problems.push(`체스맨은 최대 ${MAX_DEPLOY}장입니다`);
  if (new Set(ids).size !== ids.length) problems.push('같은 체스맨을 두 장 넣을 수 없습니다');
  units.forEach((u, i) => {
    if (u.members.length === 0) return;
    const team = { members: u.members.map((m) => ({ chessman: chessman(m.chessman), slot: m.slot })) };
    for (const e of validateTeam(team)) problems.push(`팀 ${i + 1}: ${e}`);
  });
  for (const id of new Set(ids)) {
    const c = chessman(id);
    if (!withinCap(c, cap)) problems.push(`${c.name}(소환수치 ${summonCost(c)})이 상한 ${cap}을 넘습니다`);
  }
  return problems;
}

/** 편성 칸(팀 4줄 × 자리 3칸) ↔ 유닛 목록. 빈 팀은 빠짐 */
export type FormationGrid = (string | null)[][];

export function gridFromUnits(units: readonly UnitConfig[]): FormationGrid {
  const grid: FormationGrid = Array.from({ length: MAX_DEPLOY }, () => SLOT_ORDER.map(() => null));
  units.slice(0, MAX_DEPLOY).forEach((u, i) => {
    for (const m of u.members) grid[i][SLOT_ORDER.indexOf(m.slot)] = m.chessman;
  });
  return grid;
}

export function unitsFromGrid(grid: FormationGrid): UnitConfig[] {
  return grid
    .map((row) => ({ members: row.flatMap((id, j) => (id ? [{ chessman: id, slot: SLOT_ORDER[j] }] : [])) }))
    .filter((u) => u.members.length > 0 && u.members.length <= MAX_TEAM_SIZE)
    // 혼자인 체스맨은 어느 칸에 두었든 공격 자리로 (솔로는 공격·방어 모두 자기 수치로 싸움)
    .map((u) => (u.members.length === 1 ? { members: [{ ...u.members[0], slot: 'attack' as Slot }] } : u));
}

export { SLOT_ORDER };

/** 방 전체 검사 (시작 단추를 막는 까닭) */
export function roomProblems(room: RoomSettings, seats: readonly Seat[]): string[] {
  const active = seats.filter((s) => s.kind !== 'empty');
  const problems: string[] = [];
  if (active.length < MIN_PLAYERS) problems.push(`플레이어가 ${MIN_PLAYERS}명 이상이어야 합니다`);
  if (active.length > MAX_PLAYERS) problems.push(`플레이어는 최대 ${MAX_PLAYERS}명입니다`);
  for (const s of active) for (const p of formationProblems(s.units, room.summonCap)) problems.push(`${s.name}: ${p}`);
  return problems;
}

/** 대기방 → 게임 설정. 빈 자리는 빼고, 사람 자리 번호(게임 안 플레이어 번호)를 함께 돌려줌 */
export function roomConfig(room: RoomSettings, seats: readonly Seat[], seed: number): { config: GameConfig; humans: number[] } {
  const active = seats.filter((s) => s.kind !== 'empty');
  const preset = RULE_PRESETS[room.rule];
  const config: GameConfig = {
    seed,
    map: mapById(room.mapId),
    players: active.map((s) => ({ name: s.name, units: structuredClone(s.units) })),
    summonCap: room.summonCap,
    itemPool: preset.itemPool,
    startHand: preset.startHand,
  };
  const humans = active.flatMap((s, i) => (s.kind === 'human' ? [i] : []));
  return { config, humans };
}

/** 처음 여는 대기방: 나(사람) + 봇 3명, 나머지 빈 자리. 편성은 자동 */
export function defaultSeats(seed: number, cap: number | null = DEFAULT_ROOM.summonCap): Seat[] {
  const rng = new Rng(seed);
  return SEAT_NAMES.map((name, i) => ({
    kind: i === 0 ? 'human' : i < 4 ? 'bot' : 'empty',
    name,
    units: autoFormation(rng, cap),
  }));
}
