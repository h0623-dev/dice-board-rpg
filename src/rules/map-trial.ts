import { botAction } from './game/bot';
import { applyAction } from './game/engine';
import { createGame } from './game/setup';
import type { GameState } from './game/state';
import { DEFAULT_ROOM, autoFormation, defaultSeats, roomConfig } from './lobby';
import type { MapDef } from './map';
import { Rng } from './rng';

/** 봇끼리 몇 판 돌려 본 결과 */
export interface MapTrialStats {
  games: number;
  /** 끝난 판의 바퀴 합 */
  rounds: number;
  /** 바퀴 제한까지 아무도 도착하지 못한 판 */
  timeUps: number;
  battles: number;
}

export const MAP_TRIAL_GAMES = 20;

/** 맵 시험: 자동 편성 봇 4명이 여러 판. 편성·주사위는 판 번호로만 정해 맵끼리 견주기 좋음 */
export class MapTrial {
  readonly stats: MapTrialStats = { games: 0, rounds: 0, timeUps: 0, battles: 0 };
  private state: GameState | null = null;

  constructor(
    private readonly map: MapDef,
    readonly total: number = MAP_TRIAL_GAMES,
  ) {}

  get done(): boolean {
    return this.stats.games >= this.total;
  }

  /** 행동 하나만 나아감 (화면이 멈추지 않게 조금씩) */
  step(): void {
    if (this.done) return;
    this.state ??= this.start();
    const r = applyAction(this.state, botAction(this.state));
    this.state = r.state;
    this.stats.battles += r.events.filter((e) => e.type === 'battle-start').length;
    if (r.state.pending.kind !== 'over') return;
    this.stats.games += 1;
    this.stats.rounds += r.state.turn.round;
    if (r.state.forfeit) this.stats.timeUps += 1;
    this.state = null;
  }

  private start(): GameState {
    const seed = 5000 + this.stats.games;
    const rng = new Rng(seed);
    const seats = defaultSeats(seed).map((s, i) => ({ ...s, kind: i < 4 ? ('bot' as const) : ('empty' as const), units: autoFormation(rng, null) }));
    return createGame({ ...roomConfig(DEFAULT_ROOM, seats, seed).config, map: this.map }).state;
  }
}

/** 맵 시험 결과 한 줄 평 [제안]: 끝나지 않는 판 > 너무 금방 > 긴 판 > 알맞음 */
export function mapVerdict(t: MapTrialStats): { grade: 'endless' | 'short' | 'long' | 'good'; line: string } {
  const avg = t.games ? t.rounds / t.games : 0;
  if (t.timeUps * 10 >= t.games && t.timeUps > 0) return { grade: 'endless', line: '끝나지 않는 판이 있어요. 감옥이나 생사의 갈림길을 줄여 보세요' };
  if (avg < 3) return { grade: 'short', line: '너무 금방 끝나요. 질주 칸을 줄여 보세요' };
  if (avg > 18) return { grade: 'long', line: '긴 판이 되겠어요. 시간 넉넉할 때 해 보세요' };
  return { grade: 'good', line: '한 판 하기 알맞아요' };
}
