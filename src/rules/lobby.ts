import { summonCost, withinCap } from './cost';
import { CHESSMEN, chessman } from './data/chessmen';
import { ITEM_IDS, MANNER_BANNED, MAX_HAND, START_HAND } from './data/items';
import { MAPS, mapById } from './data/maps';
import { myMap } from './mymap';
import type { GameConfig, UnitConfig } from './game/setup';
import { MAX_PLAYERS, MIN_PLAYERS } from './game/setup';
import { BOT_LEVELS, type BotLevel } from './game/bot';
import { Rng } from './rng';
import { unownedInFormation } from './shop';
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
  /** 팀전에서 편 (0 = 붉은 편, 1 = 푸른 편). 개인전에서는 쓰지 않음 */
  side: number;
}

/** 경기 방식: 개인전(2~6명) / 2:2 / 3:3 (사용자 결정 2026-12-13) */
export type MatchMode = 'solo' | '2v2' | '3v3';

export const MODE_ORDER: readonly MatchMode[] = ['solo', '2v2', '3v3'];
export const MODE_NAMES: Record<MatchMode, string> = { solo: '개인전', '2v2': '팀전 2:2', '3v3': '팀전 3:3' };
/** 팀전 인원 (편마다 절반) */
export const MODE_SIZE: Record<Exclude<MatchMode, 'solo'>, number> = { '2v2': 4, '3v3': 6 };
export const SIDE_NAMES = ['붉은 편', '푸른 편'];

export type RulePreset = 'standard' | 'manner' | 'chaos' | 'custom';

/** 룰 프리셋 [개선: 원작의 비공식 매너전 문화를 공식 옵션으로] (기획서 14절) */
export const RULE_PRESETS: Record<RulePreset, { name: string; summary: string; itemPool: readonly ItemId[]; startHand: number }> = {
  standard: { name: '정식전', summary: '카드 21종 모두, 시작 손패 3장', itemPool: ITEM_IDS, startHand: START_HAND },
  manner: { name: '매너전', summary: '방해 카드 8종(연막·보급로 차단·화약·소집령·표식) 빼고 시작 3장', itemPool: ITEM_IDS.filter((i) => !MANNER_BANNED.includes(i)), startHand: START_HAND },
  chaos: { name: '막템전', summary: '카드 21종 모두, 시작 손패 5장', itemPool: ITEM_IDS, startHand: MAX_HAND },
  // 사용자 지정은 방 설정의 customItems·customHand를 씀 (아래 roomRule). 이 값은 처음 고를 때의 기본값
  custom: { name: '사용자 지정', summary: '카드별로 켜고 끔', itemPool: ITEM_IDS, startHand: START_HAND },
};

export const RULE_ORDER: readonly RulePreset[] = ['standard', 'manner', 'chaos', 'custom'];

/** 사용자 지정 룰에서 고를 수 있는 시작 손패 장수 */
export const CUSTOM_HANDS: readonly number[] = [0, 1, 2, 3, 4, 5];

/** 방의 실제 카드 목록과 시작 손패 (사용자 지정이면 방에 저장한 값) */
export function roomRule(room: RoomSettings): { name: string; summary: string; itemPool: readonly ItemId[]; startHand: number } {
  if (room.rule !== 'custom') return RULE_PRESETS[room.rule];
  const pool = ITEM_IDS.filter((i) => (room.customItems ?? ITEM_IDS).includes(i));
  const hand = room.customHand ?? START_HAND;
  return { name: RULE_PRESETS.custom.name, summary: `카드 ${pool.length}종, 시작 손패 ${hand}장`, itemPool: pool, startHand: hand };
}

/** 사용자 지정 카드 하나 켜기·끄기 (목록 순서는 카드 순서대로) */
export function toggleCustomItem(room: RoomSettings, id: ItemId): RoomSettings {
  const now = new Set(room.customItems ?? ITEM_IDS);
  if (now.has(id)) now.delete(id);
  else now.add(id);
  return { ...room, customItems: ITEM_IDS.filter((i) => now.has(i)) };
}

/** 소환수치 상한 (체스맨 1장당) [원작 문화 100·120·150] + 200·무제한. null = 무제한 */
export const SUMMON_CAPS: readonly (number | null)[] = [100, 120, 150, 200, null];

/** 턴 제한 시간(초) [제안: 기획서 5·14절 10/20/30초]. null = 제한 없음 */
export const TURN_TIMES: readonly (number | null)[] = [null, 10, 20, 30];

export interface RoomSettings {
  /** 턴 제한 시간(초). null = 제한 없음. 예전에 저장된 방에는 없을 수 있음 */
  turnTime?: number | null;
  mapId: string;
  summonCap: number | null;
  rule: RulePreset;
  mode: MatchMode;
  /** 사용자 지정 룰: 켠 카드 (없으면 21종 모두) */
  customItems?: ItemId[];
  /** 사용자 지정 룰: 시작 손패 장수 (없으면 3장) */
  customHand?: number;
  /** 봇 실력 [제안] (없으면 보통) */
  botLevel?: BotLevel;
  /** 전투 없음: 상대와 싸우지 않고 달리기만 (수문장은 그대로) */
  noBattle?: boolean;
  /** 맵 무작위: 시작할 때마다 시드로 맵을 고름 (mapId는 무시) */
  randomMap?: boolean;
  /** 연전 판 수 (3·5, 없으면 한 판) [제안] */
  series?: number;
  /** 관전 막기 [원작: 방 설정 「관전 허용」]. 없으면 관전 허용 */
  noWatch?: boolean;
}

export const DEFAULT_ROOM: RoomSettings = { mapId: MAPS[0].id, summonCap: null, rule: 'standard', mode: 'solo', turnTime: 30 };

/** 자리별 기본 이름 (자리 6칸) */
export const SEAT_NAMES = ['아린', '보람', '세온', '도윤', '하늘', '미루'];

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
export function autoFormation(rng: Rng, cap: number | null, allowed?: ReadonlySet<string>): UnitConfig[] {
  // allowed: 가진 카드만 (사람 자리, 카드 공방)
  const pool = eligibleChessmen(cap).filter((c) => !allowed || allowed.has(c.id));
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
/** owned: 주면 사람 자리는 가진 카드만 쓸 수 있음 (카드 공방) */
export function roomProblems(room: RoomSettings, seats: readonly Seat[], owned?: ReadonlySet<string>): string[] {
  const active = seats.filter((s) => s.kind !== 'empty');
  const problems: string[] = [];
  if (room.mode === 'solo') {
    if (active.length < MIN_PLAYERS) problems.push(`플레이어가 ${MIN_PLAYERS}명 이상이어야 합니다`);
    if (active.length > MAX_PLAYERS) problems.push(`플레이어는 최대 ${MAX_PLAYERS}명입니다`);
  } else {
    const need = MODE_SIZE[room.mode];
    const counts = [0, 1].map((side) => active.filter((s) => s.side === side).length);
    if (active.length !== need) problems.push(`${MODE_NAMES[room.mode]}은 ${need}명이어야 합니다 (지금 ${active.length}명)`);
    else if (counts[0] !== need / 2) problems.push(`편마다 ${need / 2}명씩이어야 합니다 (지금 ${SIDE_NAMES[0]} ${counts[0]} · ${SIDE_NAMES[1]} ${counts[1]})`);
  }
  if (roomRule(room).itemPool.length === 0) problems.push('사용자 지정 룰: 카드를 1종 이상 켜야 합니다');
  for (const s of active) for (const p of formationProblems(s.units, room.summonCap)) problems.push(`${s.name}: ${p}`);
  if (owned) {
    for (const s of active) {
      if (s.kind !== 'human') continue;
      const missing = unownedInFormation(s.units, owned);
      if (missing.length) problems.push(`${s.name}: 가지지 않은 카드 — ${missing.join(', ')} (불씨 보관소에서 구하기)`);
    }
  }
  return problems;
}

/** 대기방 → 게임 설정. 빈 자리는 빼고, 사람 자리 번호(게임 안 플레이어 번호)를 함께 돌려줌 */
export function roomConfig(room: RoomSettings, seats: readonly Seat[], seed: number): { config: GameConfig; humans: number[] } {
  const active = seats.filter((s) => s.kind !== 'empty');
  const preset = roomRule(room);
  const config: GameConfig = {
    seed,
    map: room.randomMap ? MAPS[seed % MAPS.length] : mapById(room.mapId),
    // 개인전은 자리 번호를, 팀전은 편을 같은 편 번호로 (말 색도 이 번호로 정함)
    players: active.map((s) => ({ name: s.name, units: structuredClone(s.units), alliance: room.mode === 'solo' ? seats.indexOf(s) : s.side })),
    summonCap: room.summonCap,
    itemPool: preset.itemPool,
    startHand: preset.startHand,
    ...(room.noBattle ? { noBattle: true } : {}),
  };
  const humans = active.flatMap((s, i) => (s.kind === 'human' ? [i] : []));
  return { config, humans };
}

/** 처음 여는 대기방: 나(사람) + 봇 3명, 나머지 빈 자리. 편성은 자동. 편은 번갈아 */
export function defaultSeats(seed: number, cap: number | null = DEFAULT_ROOM.summonCap): Seat[] {
  const rng = new Rng(seed);
  return SEAT_NAMES.map((name, i) => ({
    kind: i === 0 ? 'human' : i < 4 ? 'bot' : 'empty',
    name,
    units: autoFormation(rng, cap),
    side: i % 2,
  }));
}

/**
 * 경기 방식을 바꿀 때 자리 맞추기: 팀전이면 앞에서부터 필요한 인원만 남기고(빈 자리는 봇으로 채움)
 * 편을 번갈아 나눔. 개인전으로 돌아오면 그대로 둠.
 */
export function seatsForMode(seats: readonly Seat[], mode: MatchMode): Seat[] {
  if (mode === 'solo') return seats.map((s) => ({ ...s }));
  const need = MODE_SIZE[mode];
  return seats.map((s, i) => ({
    ...s,
    kind: i < need ? (s.kind === 'empty' ? 'bot' : s.kind) : 'empty',
    side: i % 2,
  }));
}

// ─── 이 기기에 저장 [제안] ─────────────────────────────

/** 저장된 편성이 모양이 맞고 아는 체스맨만 쓰나 (규칙 검사는 formationProblems가 따로) */
export function parseUnits(v: unknown): UnitConfig[] | null {
  if (!Array.isArray(v) || v.length > MAX_DEPLOY) return null;
  const known = new Set(CHESSMEN.map((c) => c.id));
  const slots = new Set<Slot>(['attack', 'defense', 'intellect']);
  const out: UnitConfig[] = [];
  for (const u of v) {
    const members = (u as Partial<UnitConfig>)?.members;
    if (!Array.isArray(members) || members.length === 0 || members.length > MAX_TEAM_SIZE) return null;
    if (!members.every((m) => m && known.has(m.chessman) && slots.has(m.slot))) return null;
    out.push({ members: members.map((m) => ({ chessman: m.chessman, slot: m.slot })) });
  }
  return out;
}

/** 대기방 상태(방 설정 + 자리)를 저장 글에서 읽음. 깨졌으면 null (그러면 처음 대기방) */
export function parseLobbyState(raw: string | null, seed: number): { room: RoomSettings; seats: Seat[] } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { room?: Partial<RoomSettings>; seats?: Partial<Seat>[] };
    const r = v?.room;
    if (!r || !Array.isArray(v.seats) || v.seats.length !== SEAT_NAMES.length) return null;
    if (typeof r.mapId !== 'string' || !(MAPS.some((m) => m.id === r.mapId) || myMap(r.mapId)) || !RULE_ORDER.includes(r.rule as RulePreset) || !MODE_ORDER.includes(r.mode as MatchMode)) return null;
    const rng = new Rng(seed);
    const room: RoomSettings = {
      mapId: r.mapId,
      summonCap: SUMMON_CAPS.includes(r.summonCap ?? null) ? (r.summonCap ?? null) : null,
      rule: r.rule as RulePreset,
      mode: r.mode as MatchMode,
      turnTime: TURN_TIMES.includes(r.turnTime ?? null) ? (r.turnTime ?? null) : DEFAULT_ROOM.turnTime,
      ...(Array.isArray(r.customItems) ? { customItems: r.customItems.filter((id): id is ItemId => ITEM_IDS.includes(id as ItemId)) } : {}),
      ...(typeof r.customHand === 'number' && CUSTOM_HANDS.includes(r.customHand) ? { customHand: r.customHand } : {}),
      ...(BOT_LEVELS.includes(r.botLevel as BotLevel) ? { botLevel: r.botLevel } : {}),
      ...(r.noBattle === true ? { noBattle: true } : {}),
      ...(r.randomMap === true ? { randomMap: true } : {}),
      ...(r.series === 3 || r.series === 5 ? { series: r.series } : {}),
      ...(r.noWatch === true ? { noWatch: true } : {}),
    };
    const kinds: SeatKind[] = ['human', 'bot', 'empty'];
    const seats: Seat[] = v.seats.map((s, i) => ({
      kind: kinds.includes(s?.kind as SeatKind) ? (s!.kind as SeatKind) : 'empty',
      name: typeof s?.name === 'string' && s.name.trim() ? s.name.slice(0, 12) : SEAT_NAMES[i],
      // 모르는 체스맨이 섞였으면(데이터가 바뀜) 자동 편성으로
      units: parseUnits(s?.units) ?? autoFormation(rng, room.summonCap),
      side: s?.side === 1 ? 1 : 0,
    }));
    return { room, seats };
  } catch {
    return null;
  }
}

/** 내 편성 저장 칸 수 */
export const FORMATION_SLOTS = 3;

/** 저장 칸 이름 글자 수 */
export const SLOT_NAME_MAX = 10;

/** 저장 칸 하나. name이 비었으면 화면에서 첫 체스맨으로 이름을 지음 */
export interface FormationSlot {
  name: string;
  units: UnitConfig[];
}

/** 저장 칸 이름 다듬기: 줄바꿈·이어진 빈칸은 한 칸으로, 10자까지 */
export function cleanSlotName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const flat = raw.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim();
  return [...flat].slice(0, SLOT_NAME_MAX).join('').trim();
}

/** 저장 칸들을 읽음. 빈 칸·깨진 칸은 null */
export function parseFormationSlots(raw: string | null): (FormationSlot | null)[] {
  const out: (FormationSlot | null)[] = Array.from({ length: FORMATION_SLOTS }, () => null);
  if (!raw) return out;
  try {
    const v = JSON.parse(raw) as unknown[];
    if (!Array.isArray(v)) return out;
    const names = (v[FORMATION_SLOTS] as { names?: unknown } | null | undefined)?.names;
    for (let i = 0; i < FORMATION_SLOTS; i++) {
      const u = parseUnits(v[i]);
      out[i] = u && u.length > 0 ? { name: cleanSlotName(Array.isArray(names) ? names[i] : ''), units: u } : null;
    }
  } catch {
    /* 빈 칸들 */
  }
  return out;
}

/** 저장 칸들을 적음. 이름은 편성들 뒤에 따로 붙임: 이름을 모르는 예전 판도 편성은 그대로 읽게 */
export function packFormationSlots(slots: readonly (FormationSlot | null)[]): string {
  return JSON.stringify([...Array.from({ length: FORMATION_SLOTS }, (_, i) => slots[i]?.units ?? null), { names: Array.from({ length: FORMATION_SLOTS }, (_, i) => slots[i]?.name ?? '') }]);
}
