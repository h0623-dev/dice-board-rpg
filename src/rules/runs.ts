// 지난 기록과 달리기 [제안 2026-12-29]: 맵마다 내가 가장 적은 차례 만에 도착한 판의 발자취. 보여 주기만 하고 규칙에는 영향 없음
import type { ChronicleSave } from './chronicle';
import { CHESSMEN } from './data/chessmen';
import { MAPS } from './data/maps';
import { isMyMap, myMap } from './mymap';
import { ROUND_LIMIT, applyAction } from './game/engine';
import { championChessman, playerDistance, unitDistance, unitsOf } from './game/query';
import { createGame, type GameConfig } from './game/setup';
import type { Action, GameState } from './game/state';
import { distanceToGoal, type TileId } from './map';
import { replayConfig, type ReplaySave } from './replay';

export interface BestRun {
  /** 도착한 말의 대표 체스맨 */
  who: string;
  /** 내 차례가 끝날 때마다 그 말이 있던 칸. 마지막은 도착 칸 */
  path: TileId[];
}

/** 맵 id → 가장 빠른 판 */
export type RunLog = Record<string, BestRun>;

/** 지금까지 끝난 내 차례 수. 차례는 건너뛰지 않고 돌아가므로 상태만 보고 앎 (무르기·이어 하기에도 맞음) */
export function turnsDone(s: GameState, me: number): number {
  return s.turn.round - 1 + (s.turn.index > s.order.indexOf(me) ? 1 : 0);
}

/** 이 판에서 me가 도착했으면 그 발자취, 아니면 null */
export function runOf(config: GameConfig, actions: readonly Action[], me: number): BestRun | null {
  let s = createGame(config).state;
  let done = turnsDone(s, me);
  const marks: { units: Map<string, TileId>; lead: TileId }[] = [];
  for (const a of actions) {
    if (s.pending.kind === 'over') break;
    const r = applyAction(s, a);
    s = r.state;
    if (s.pending.kind === 'over') {
      const unit = r.events.find((e) => e.type === 'over')?.unit;
      const goal = s.units.find((u) => u.id === unit)?.tile;
      const who = championChessman(s, me);
      if (s.winner !== me || !unit || !goal || !who) return null;
      // 도착한 말이 나중에 나온 말이면 그 전까지는 가장 앞선 말
      return { who, path: [...marks.map((m) => m.units.get(unit) ?? m.lead), goal] };
    }
    if (turnsDone(s, me) === done) continue;
    done = turnsDone(s, me);
    const mine = unitsOf(s, me);
    const lead = mine.reduce((x, y) => (unitDistance(s, y) < unitDistance(s, x) ? y : x));
    marks.push({ units: new Map(mine.map((u) => [u.id, u.tile])), lead: lead.tile });
  }
  return null;
}

/** 더 적은 차례 만에 도착했으면 바꿈. saved = 줄인 차례 수 (처음이면 null) */
export function addRun(old: RunLog | undefined, mapId: string, run: BestRun, prev = old?.[mapId]): { log: RunLog; best: boolean; saved: number | null } {
  // 이번 주의 맵은 매주 바뀌므로 지난 주 것은 지움
  const log = isMyMap(mapId) ? Object.fromEntries(Object.entries(old ?? {}).filter(([id]) => !isMyMap(id))) : old;
  if (prev && prev.path.length <= run.path.length) return { log: { ...log, [mapId]: prev }, best: false, saved: null };
  return { log: { ...log, [mapId]: run }, best: true, saved: prev ? prev.path.length - run.path.length : null };
}

/** 이 맵의 지난 기록. 저장된 것이 없으면 남아 있는 다시보기에서 찾음 (이 기능이 생기기 전에 이긴 판) */
export function bestRun(save: ChronicleSave, replays: ReplaySave, mapId: string): BestRun | null {
  if (save.runs?.[mapId]) return save.runs[mapId];
  let best: BestRun | null = null;
  for (const r of replays.items) {
    if (r.mapId !== mapId) continue;
    const mine = save.entries.find((e) => e.at === r.at)?.rows.filter((x) => x.human) ?? [];
    const seats = r.players.flatMap((p, i) => (p.name === mine[0]?.name ? [i] : []));
    if (mine.length !== 1 || mine[0].rank !== 1 || seats.length !== 1) continue;
    try {
      const run = runOf(replayConfig(r), r.actions, seats[0]);
      if (run && (!best || run.path.length < best.path.length)) best = run;
    } catch {
      // 규칙이 바뀌어 다시 돌릴 수 없는 옛 기록
    }
  }
  return best;
}

/** 내 차례가 done번 끝났을 때 잔상이 있는 칸. 아직 출발 전이면 null */
export function runTile(run: BestRun, done: number): { tile: TileId; arrived: boolean } | null {
  if (done <= 0) return null;
  return { tile: run.path[Math.min(done, run.path.length) - 1], arrived: done >= run.path.length };
}

/** 잔상이 나보다 몇 칸 앞인가 (음수면 내가 앞) */
export function runLead(s: GameState, me: number, tile: TileId): number {
  return playerDistance(s, me) - distanceToGoal(s.map, tile);
}

export function parseRuns(v: unknown): RunLog | null {
  if (!v || typeof v !== 'object') return null;
  const out: RunLog = {};
  const week = Object.keys(v).filter(isMyMap).flatMap((id) => myMap(id) ?? []).slice(-1);
  for (const map of [...MAPS, ...week]) {
    const r = (v as Record<string, Partial<BestRun> | undefined>)[map.id];
    if (!r || typeof r !== 'object' || !Array.isArray(r.path) || !r.path.length || r.path.length > ROUND_LIMIT) continue;
    const kinds = new Map(map.tiles.map((t) => [t.id, t.kind]));
    if (!CHESSMEN.some((c) => c.id === r.who) || !r.path.every((t) => kinds.has(t)) || kinds.get(r.path.at(-1)!) !== 'goal') continue;
    out[map.id] = { who: r.who!, path: [...r.path] };
  }
  return Object.keys(out).length ? out : null;
}
