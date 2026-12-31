// 원정길 [제안 2026-12-29]: 구간 → 판 설정, 끝난 판 → 별 셋, 기록 더하기. 구간 자료는 data/journey.ts
import { JOURNEY, type JourneyFoe, type JourneyGoal, type JourneyStage } from './data/journey';
import { gameResult } from './game/result';
import type { GameConfig, UnitConfig } from './game/setup';
import type { Action, GameState } from './game/state';
import { gameSummary } from './game/stats-summary';
import { DEFAULT_ROOM, SLOT_ORDER, roomConfig, type RoomSettings, type Seat } from './lobby';

/** 구간 기록: 별 (1 = 이기기, 2 = 둘째, 4 = 셋째) · 이긴 판 중 가장 짧은 턴 · 해 본 판 수 */
export interface JourneyRecord {
  stars: number;
  turns?: number;
  tries: number;
  /** 이긴 뒤 이야기를 보고 동료가 합류함 */
  told?: true;
}
export type JourneyLog = Record<string, JourneyRecord>;

export function foeUnits(foe: JourneyFoe): UnitConfig[] {
  return foe.teams.map((t) => ({ members: t.split(' ').map((id, i) => ({ chessman: id, slot: SLOT_ORDER[i] })) }));
}

export function journeyRoom(stage: JourneyStage): RoomSettings {
  return { ...DEFAULT_ROOM, mapId: stage.mapId, mode: stage.foes.some((f) => f.ally) ? '2v2' : 'solo', botLevel: stage.bot, ...(stage.noBattle ? { noBattle: true } : {}) };
}

/** 구간 판: 나는 0번 자리 (2:2면 나와 같은 편은 0편) */
export function journeyConfig(stage: JourneyStage, me: { name: string; units: UnitConfig[] }, seed: number): { config: GameConfig; humans: number[] } {
  const seats: Seat[] = [
    { kind: 'human', name: me.name, units: me.units, side: 0 },
    ...stage.foes.map((f): Seat => ({ kind: 'bot', name: f.name, units: foeUnits(f), side: f.ally ? 0 : 1 })),
  ];
  // 팀전은 편을 번갈아 앉힘 (보통 2:2 방과 같은 차례)
  if (stage.foes.some((f) => f.ally)) seats.splice(1, 3, seats[2], seats[1], seats[3]);
  return roomConfig(journeyRoom(stage), seats, seed);
}

export function goalText(g: JourneyGoal): string {
  switch (g.kind) {
    case 'turns':
      return `${g.n}턴 안에 이기기`;
    case 'battles':
      return `전투 ${g.n}번 이기기`;
    case 'cards':
      return `카드 ${g.n}장까지만 쓰기`;
    case 'abilities':
      return `어빌리티 ${g.n}번 쓰기`;
    case 'lead':
      return `${g.n}칸 이상 앞서 이기기`;
  }
}

/** 판 도중에 보여 주는 짧은 글: 「8/14턴」 「전투 1/2」 */
export function goalProgress(g: JourneyGoal, value: number): string {
  switch (g.kind) {
    case 'turns':
      return `${value}/${g.n}턴`;
    case 'battles':
      return `전투 ${value}/${g.n}`;
    case 'cards':
      return `카드 ${value}/${g.n}장`;
    case 'abilities':
      return `어빌리티 ${value}/${g.n}`;
    case 'lead':
      return `${g.n}칸 앞서기`;
  }
}

/** 별 셋의 글 */
export function goalTexts(stage: JourneyStage): [string, string, string] {
  return ['이기기', goalText(stage.goals[0]), goalText(stage.goals[1])];
}

/** 지금까지의 값: 판 도중에 보여 주는 셈과 끝난 판의 별에 함께 씀 */
export function goalValue(g: JourneyGoal, s: GameState, config: GameConfig, actions: readonly Action[], me: number): number {
  const rows = gameResult(s);
  const mine = rows.find((r) => r.player === me)!;
  switch (g.kind) {
    case 'turns':
      return s.turn.number;
    case 'battles':
      return mine.battleWins;
    case 'lead':
      return Math.min(...rows.filter((r) => r.alliance !== mine.alliance).map((r) => r.distance));
    case 'cards':
      return gameSummary(config, actions)[me].cards;
    case 'abilities':
      return gameSummary(config, actions)[me].abilities;
  }
}

export function goalMet(g: JourneyGoal, value: number): boolean {
  return g.kind === 'turns' || g.kind === 'cards' ? value <= g.n : value >= g.n;
}

/** 끝난 판의 별 (비트). 지거나 몰수면 0 — 둘째·셋째 별도 이겨야 얻음 */
export function journeyStars(stage: JourneyStage, s: GameState, config: GameConfig, actions: readonly Action[], me: number): number {
  if (s.pending.kind !== 'over' || s.forfeit) return 0;
  const rows = gameResult(s);
  if (rows[0].alliance !== rows.find((r) => r.player === me)?.alliance) return 0;
  return stage.goals.reduce((stars, g, i) => stars | (goalMet(g, goalValue(g, s, config, actions, me)) ? 2 << i : 0), 1);
}

export function starCount(stars: number): number {
  return (stars & 1) + ((stars >> 1) & 1) + ((stars >> 2) & 1);
}

/** 한 판을 기록에 더함: 별은 판마다 모아 감 */
export function addJourney(log: JourneyLog | undefined, id: string, stars: number, turns: number): JourneyLog {
  const old = log?.[id] ?? { stars: 0, tries: 0 };
  const best = stars & 1 ? Math.min(old.turns ?? turns, turns) : old.turns;
  return { ...log, [id]: { stars: old.stars | stars, tries: old.tries + 1, ...(best === undefined ? {} : { turns: best }), ...(old.told ? { told: true as const } : {}) } };
}

export function journeyStage(id: unknown): JourneyStage | undefined {
  return JOURNEY.find((x) => x.id === id);
}

/** 열린 구간 수: 이긴 구간 다음까지 */
export function openStages(log: JourneyLog | undefined): number {
  const first = JOURNEY.findIndex((x) => !((log?.[x.id]?.stars ?? 0) & 1));
  return first < 0 ? JOURNEY.length : first + 1;
}

export function clearedStages(log: JourneyLog | undefined): number {
  return JOURNEY.filter((x) => (log?.[x.id]?.stars ?? 0) & 1).length;
}

export function totalStars(log: JourneyLog | undefined): number {
  return JOURNEY.reduce((n, x) => n + starCount(log?.[x.id]?.stars ?? 0), 0);
}

export function parseJourney(v: unknown): JourneyLog | null {
  if (!v || typeof v !== 'object') return null;
  const out: JourneyLog = {};
  const count = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0;
  for (const x of JOURNEY) {
    const r = (v as Record<string, Partial<JourneyRecord> | undefined>)[x.id];
    if (!r || typeof r !== 'object' || !count(r.tries)) continue;
    // 이기지 않은 판의 별은 없음
    const stars = typeof r.stars === 'number' && Number.isInteger(r.stars) && r.stars & 1 ? r.stars & 7 : 0;
    out[x.id] = { stars, tries: r.tries, ...(stars && count(r.turns) ? { turns: r.turns } : {}), ...(stars && r.told === true ? { told: true as const } : {}) };
  }
  return Object.keys(out).length ? out : null;
}
