import { mapById } from './data/maps';
import { applyAction } from './game/engine';
import { createGame, type GameConfig, type PlayerConfig } from './game/setup';
import type { Action, GameState } from './game/state';
import type { ItemId } from './types';

/**
 * 판 기록 다시보기 [제안: 기획서 16절 「판 기록 다시보기(후순위)」].
 * 규칙 엔진은 시드 고정 난수라, 처음 설정 + 고른 행동 목록만 있으면 같은 판이 똑같이 다시 돌아감.
 * 이 기기에 최근 몇 판만 저장 (맵은 id로만 적어 크기를 줄임).
 */
export interface ReplayRecord {
  /** 연대기 기록과 같은 시각 (ChronicleEntry.at) */
  at: string;
  mapId: string;
  seed: number;
  players: PlayerConfig[];
  summonCap: number | null;
  itemPool: ItemId[] | null;
  startHand: number | null;
  /** 전투 없음 방 (예전 기록엔 없음) */
  noBattle?: boolean;
  actions: Action[];
}

export interface ReplaySave {
  version: 1;
  items: ReplayRecord[];
}

/** 저장해 두는 판 수 */
export const MAX_REPLAYS = 5;
/** 한 판 행동 수 상한 (깨진 기록·너무 긴 판은 저장하지 않음) */
export const MAX_REPLAY_ACTIONS = 4000;

export function packReplay(config: GameConfig, actions: readonly Action[], at: string): ReplayRecord {
  return {
    at,
    mapId: config.map.id,
    seed: config.seed,
    players: structuredClone(config.players),
    summonCap: config.summonCap ?? null,
    itemPool: config.itemPool ? [...config.itemPool] : null,
    startHand: config.startHand ?? null,
    ...(config.noBattle ? { noBattle: true } : {}),
    actions: structuredClone([...actions]),
  };
}

export function replayConfig(r: ReplayRecord): GameConfig {
  return {
    seed: r.seed,
    map: mapById(r.mapId),
    players: structuredClone(r.players),
    summonCap: r.summonCap,
    ...(r.itemPool ? { itemPool: r.itemPool } : {}),
    ...(r.startHand !== null ? { startHand: r.startHand } : {}),
    ...(r.noBattle ? { noBattle: true } : {}),
  };
}

/** 기록대로 끝까지 돌린 마지막 상태 (검사용). 기록이 규칙과 안 맞으면 오류 */
export function replayToEnd(r: ReplayRecord): GameState {
  let state = createGame(replayConfig(r)).state;
  for (const a of r.actions) state = applyAction(state, a).state;
  return state;
}

/** 새 기록을 앞에 넣고 최근 MAX_REPLAYS판만 남김. 너무 긴 판은 넣지 않음 */
export function addReplay(save: ReplaySave, r: ReplayRecord): ReplaySave {
  if (r.actions.length === 0 || r.actions.length > MAX_REPLAY_ACTIONS) return save;
  return { version: 1, items: [r, ...save.items.filter((x) => x.at !== r.at)].slice(0, MAX_REPLAYS) };
}

export function emptyReplays(): ReplaySave {
  return { version: 1, items: [] };
}

/** 저장된 글을 읽음. 모양이 다르면 빈 목록 (맵이 없어진 기록은 뺌) */
export function parseReplays(raw: string | null): ReplaySave {
  if (!raw) return emptyReplays();
  try {
    const v = JSON.parse(raw) as Partial<ReplaySave>;
    if (!v || v.version !== 1 || !Array.isArray(v.items)) return emptyReplays();
    const items = v.items.filter((r): r is ReplayRecord => {
      if (!r || typeof r.at !== 'string' || typeof r.mapId !== 'string' || typeof r.seed !== 'number') return false;
      if (!Array.isArray(r.players) || !Array.isArray(r.actions)) return false;
      try {
        mapById(r.mapId);
        return true;
      } catch {
        return false;
      }
    });
    return { version: 1, items: items.slice(0, MAX_REPLAYS) };
  } catch {
    return emptyReplays();
  }
}

export function findReplay(save: ReplaySave, at: string): ReplayRecord | null {
  return save.items.find((r) => r.at === at) ?? null;
}
