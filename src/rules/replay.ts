import { mapById } from './data/maps';
import { applyAction } from './game/engine';
import { createGame, type GameConfig, type PlayerConfig } from './game/setup';
import type { Action, GameState } from './game/state';
import type { BotLevel } from './game/bot';
import type { ItemId } from './types';
import { journeyStage } from './journey';
import { parseSeries, type Series } from './series';
import { parseShadow, type ShadowSeat } from './style';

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
  /** 보관한 판: 최근 판에서 밀려나도 남김 [제안 2026-12-17] */
  kept?: boolean;
  actions: Action[];
}

export interface ReplaySave {
  version: 1;
  items: ReplayRecord[];
}

/** 저장해 두는 판 수 (보관하지 않은 최근 판) */
export const MAX_REPLAYS = 5;
/** 보관할 수 있는 판 수 [제안 2026-12-17] */
export const MAX_KEPT = 5;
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

/** 최근 MAX_REPLAYS판(보관 안 한 것) + 보관한 판 MAX_KEPT판까지, 새 판이 앞 */
function trimReplays(items: readonly ReplayRecord[]): ReplayRecord[] {
  const sorted = [...items].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const recent = sorted.filter((r) => !r.kept).slice(0, MAX_REPLAYS);
  const kept = sorted.filter((r) => r.kept).slice(0, MAX_KEPT);
  return sorted.filter((r) => recent.includes(r) || kept.includes(r));
}

/** 새 기록을 앞에 넣고 최근 MAX_REPLAYS판(+ 보관한 판)만 남김. 너무 긴 판은 넣지 않음 */
export function addReplay(save: ReplaySave, r: ReplayRecord): ReplaySave {
  if (r.actions.length === 0 || r.actions.length > MAX_REPLAY_ACTIONS) return save;
  return { version: 1, items: trimReplays([r, ...save.items.filter((x) => x.at !== r.at)]) };
}

/** 보관하기·풀기 [제안 2026-12-17]. 보관이 꽉 찼으면 까닭 (푼 판은 최근 판이 아니면 바로 사라질 수 있음) */
export function toggleKeep(save: ReplaySave, at: string): ReplaySave | string {
  const r = save.items.find((x) => x.at === at);
  if (!r) return '다시보기 기록이 없어요';
  if (!r.kept && save.items.filter((x) => x.kept).length >= MAX_KEPT) return `보관은 ${MAX_KEPT}판까지예요. 다른 판의 보관을 먼저 풀어 주세요`;
  const items = save.items.map((x) => {
    if (x.at !== at) return x;
    const { kept: _k, ...rest } = x;
    return r.kept ? rest : { ...rest, kept: true };
  });
  return { version: 1, items: trimReplays(items) };
}

/** 보관한 판 (새 판이 앞) */
export function keptReplays(save: ReplaySave): ReplayRecord[] {
  return save.items.filter((r) => r.kept);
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
    return { version: 1, items: trimReplays(items.map((r) => (r.kept === true ? r : (({ kept: _k, ...rest }) => rest)(r)))) };
  } catch {
    return emptyReplays();
  }
}

export function findReplay(save: ReplaySave, at: string): ReplayRecord | null {
  return save.items.find((r) => r.at === at) ?? null;
}

/**
 * 하다 만 판 [제안]: 휴대폰에서 창이 닫히거나 새로 고침돼도 이어서 하도록,
 * 처음 설정 + 지금까지 행동을 한 판만 저장. 판이 끝나거나 직접 그만두면 지움.
 */
export interface OngoingGame {
  version: 1;
  record: ReplayRecord;
  /** 사람이 조작하는 플레이어 번호 */
  humans: number[];
  turnTime: number | null;
  botLevel?: BotLevel;
  /** 대기방에서 시작한 판인가 (끝나면 대기방으로) */
  lobby: boolean;
  /** 오늘의 도전 판이면 그 날짜 */
  daily?: string;
  /** 원정길 판이면 그 구간 */
  journey?: string;
  /** 내 그림자와 겨루는 판이면 그림자 자리와 두는 법 [제안 2026-12-30] */
  shadow?: ShadowSeat;
  /** 내가 고르지 않은 내 행동 번호 (자동 진행·시간 넘김). 내 버릇 셈에서 뺌 */
  auto?: number[];
  /** 지금까지 진행한 시간 (밀리초, 등유 지급 조건) */
  playedMs?: number;
  /** 연전 중이면 지난 판까지의 순위 */
  series?: Series;
}

/** 저장된 글 → 하다 만 판. 깨졌거나 맵이 없거나 행동이 없으면 null */
export function parseOngoing(raw: string | null): OngoingGame | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<OngoingGame>;
    if (!v || v.version !== 1 || !v.record || !Array.isArray(v.humans) || v.humans.length === 0) return null;
    const items = parseReplays(JSON.stringify({ version: 1, items: [v.record] })).items;
    if (items.length === 0 || items[0].actions.length === 0) return null;
    return {
      version: 1,
      record: items[0],
      humans: v.humans.filter((h): h is number => Number.isInteger(h) && h >= 0),
      turnTime: typeof v.turnTime === 'number' && v.turnTime > 0 ? v.turnTime : null,
      ...(v.botLevel === 'easy' || v.botLevel === 'habit' || v.botLevel === 'hard' ? { botLevel: v.botLevel } : {}),
      lobby: v.lobby === true,
      ...(typeof v.daily === 'string' ? { daily: v.daily } : {}),
      ...(journeyStage(v.journey) ? { journey: v.journey } : {}),
      ...(parseShadow(v.shadow) ? { shadow: parseShadow(v.shadow)! } : {}),
      ...(Array.isArray(v.auto) && v.auto.length ? { auto: v.auto.filter((i) => Number.isInteger(i) && i >= 0) } : {}),
      ...(typeof v.playedMs === 'number' && v.playedMs >= 0 ? { playedMs: v.playedMs } : {}),
      ...(parseSeries(v.series) ? { series: parseSeries(v.series)! } : {}),
    };
  } catch {
    return null;
  }
}

/** 하다 만 판을 지금 상태까지 다시 돌림. 기록이 규칙에 안 맞으면 null */
export function resumeState(g: OngoingGame): GameState | null {
  try {
    const s = replayToEnd(g.record);
    return s.pending.kind === 'over' ? null : s;
  } catch {
    return null;
  }
}
