import { summonCost, withinCap } from '../cost';
import { chessman } from '../data/chessmen';
import { ITEM_IDS, MAX_HAND, START_HAND, drawItem } from '../data/items';
import { keeper } from '../data/keepers';
import { validateMap, type MapDef } from '../map';
import { MAX_DEPLOY, validateTeam } from '../team';
import type { ItemId, Slot } from '../types';
import { emit, startTurn, type Ctx } from './engine';
import { itemName } from './query';
import type { GameEvent, GameState } from './state';
import { GameRng } from './stats';

export interface UnitConfig {
  members: { chessman: string; slot: Slot }[];
}

export interface PlayerConfig {
  name: string;
  /** 팀전 편 번호. 생략하면 개인전 */
  alliance?: number;
  /** 최대 4장, 팀은 1~3명 [원작] */
  units: UnitConfig[];
}

export interface GameConfig {
  seed: number;
  map: MapDef;
  players: PlayerConfig[];
  /** 소환수치 상한 (체스맨 1장당). null·생략 = 무제한 */
  summonCap?: number | null;
  /** 룰 프리셋에 따라 나오는 아이템 */
  itemPool?: readonly ItemId[];
  /** 시작 손패 (정식 3장, 막템전 5장) */
  startHand?: number;
  /** 전투 없음: 상대 유닛과는 싸우지 않음 (수문장 전투는 그대로) [원작 전투 없음 맵 + 제안] */
  noBattle?: boolean;
  /** 테스트용: 정해 둔 난수 */
  rigged?: number[];
}

export const MIN_PLAYERS = 2;
/** 인원 2~6명 (사용자 결정 2026-12-13. 원작은 2~8명) */
export const MAX_PLAYERS = 6;

export function validateConfig(c: GameConfig): string[] {
  const errors = validateMap(c.map).map((e) => `맵: ${e}`);
  if (c.players.length < MIN_PLAYERS || c.players.length > MAX_PLAYERS) errors.push(`인원은 ${MIN_PLAYERS}~${MAX_PLAYERS}명이어야 합니다`);
  for (const p of c.players) {
    const ids = p.units.flatMap((u) => u.members.map((m) => m.chessman));
    if (p.units.length === 0) errors.push(`${p.name}: 유닛이 없습니다`);
    if (ids.length > MAX_DEPLOY) errors.push(`${p.name}: 체스맨은 최대 ${MAX_DEPLOY}장입니다`);
    // [제안] 한 판에 같은 카드는 1장만
    if (new Set(ids).size !== ids.length) errors.push(`${p.name}: 같은 체스맨을 두 장 넣을 수 없습니다`);
    for (const u of p.units) {
      const team = { members: u.members.map((m) => ({ chessman: chessman(m.chessman), slot: m.slot })) };
      for (const e of validateTeam(team)) errors.push(`${p.name}: ${e}`);
      for (const m of team.members) {
        if (!withinCap(m.chessman, c.summonCap ?? null)) {
          errors.push(`${p.name}: ${m.chessman.name}(소환수치 ${summonCost(m.chessman)})이 상한 ${c.summonCap}을 넘습니다`);
        }
      }
    }
  }
  const start = c.startHand ?? START_HAND;
  if (start < 0 || start > MAX_HAND) errors.push(`시작 손패는 0~${MAX_HAND}장이어야 합니다`);
  if ((c.itemPool ?? ITEM_IDS).length === 0) errors.push('아이템 목록이 비었습니다');
  return errors;
}

/** 시작 순서 [제안] 모두 6면체 1개, 높은 순. 같은 눈끼리는 다시 굴림 */
function decideOrder(ctx: Ctx, ids: number[], lines: string[]): number[] {
  if (ids.length <= 1) return ids;
  const rolls = ids.map((id) => ({ id, v: ctx.rng.die(6) }));
  lines.push(rolls.map((r) => `${ctx.s.players[r.id].name} ${r.v}`).join(', '));
  const values = [...new Set(rolls.map((r) => r.v))].sort((a, b) => b - a);
  return values.flatMap((v) => {
    const group = rolls.filter((r) => r.v === v).map((r) => r.id);
    return decideOrder(ctx, group, lines);
  });
}

export function createGame(config: GameConfig): { state: GameState; events: GameEvent[] } {
  const errors = validateConfig(config);
  if (errors.length > 0) throw new Error(errors.join('\n'));
  const map = structuredClone(config.map);
  const itemPool = [...(config.itemPool ?? ITEM_IDS)];
  const s: GameState = {
    map,
    rng: new GameRng(config.seed, []).state,
    rigged: [...(config.rigged ?? [])],
    attribute: map.attribute,
    players: config.players.map((p, i) => ({
      id: i,
      name: p.name,
      alliance: p.alliance ?? i,
      hand: [],
      sageRings: 0,
      effects: [],
      battleWins: 0,
    })),
    units: config.players.flatMap((p, i) =>
      p.units.map((u, k) => ({
        id: `p${i}u${k}`,
        owner: i,
        members: u.members.map((m) => ({ chessman: m.chessman, slot: u.members.length === 1 ? 'attack' : m.slot, gauge: 0, leapPenalty: 0 })),
        tile: map.start,
        trail: [map.start],
        jail: 0,
        luck: null,
        effects: [],
      })),
    ),
    keepers: map.keepers.map((k, i) => ({ id: `k${i}`, keeper: keeper(k.keeper).id, tile: k.tile })),
    bombs: [],
    overrides: {},
    mysteries: {},
    order: [],
    turn: { number: 0, round: 1, index: 0, abilityUsed: false, itemUsed: false, rolled: false, jailedAtStart: [] },
    motion: null,
    battle: null,
    pending: { kind: 'over' },
    winner: null,
    ranking: null,
    itemPool,
    ...(config.noBattle ? { noBattle: true } : {}),
    nextId: map.keepers.length,
  };
  const ctx: Ctx = { s, rng: new GameRng(s.rng, s.rigged), events: [] };

  const lines: string[] = [];
  s.order = decideOrder(
    ctx,
    s.players.map((p) => p.id),
    lines,
  );
  emit(ctx, { type: 'setup', text: `맵 「${map.name}」, ${s.players.length}명. 선 굴림: ${lines.join(' / ')}` });
  emit(ctx, { type: 'setup', text: `순서: ${s.order.map((id) => s.players[id].name).join(' → ')}` });

  // 시작 손패: 완전 랜덤 [원작]
  for (const p of s.players) {
    p.hand = Array.from({ length: config.startHand ?? START_HAND }, () => drawItem(ctx.rng, itemPool));
    emit(ctx, { type: 'setup', player: p.id, text: `${p.name} 시작 카드: ${p.hand.map(itemName).join(', ')}` });
  }

  startTurn(ctx);
  s.rng = ctx.rng.state;
  return { state: s, events: ctx.events };
}
