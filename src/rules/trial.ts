import { applyAction } from './game/engine';
import { botAction } from './game/bot';
import { unitDistance } from './game/query';
import { createGame, type UnitConfig } from './game/setup';
import type { GameState } from './game/state';
import { autoFormation, roomConfig, type RoomSettings, type Seat } from './lobby';
import { Rng } from './rng';

/**
 * 편성 시험 [제안 2026-12-27]: 이 편성을 봇에게 맡겨 자동 편성 상대 3명과 개인전을 여러 판 돌려 봄.
 * 상대 편성·주사위·자리는 판 번호로만 정해서, 편성을 바꿔 다시 시험해도 같은 상대를 만남 (편성끼리 견주기 좋음).
 */
export const TRIAL_GAMES = 100;
export const TRIAL_PLAYERS = 4;
export const TRIAL_SEED = 1000;
/** 끝나지 않는 판을 막는 턴 수 (넘으면 끝내지 못한 판으로 셈) */
const MAX_TURNS = 400;

export interface TrialTeam {
  battles: number;
  wins: number;
  /** 이 팀이 가장 먼저 도착해 이긴 판 */
  goals: number;
}

export interface TrialStats {
  games: number;
  /** ranks[0] = 1위 판 수. 아무도 도착하지 못한 판은 넣지 않음 */
  ranks: number[];
  /** 아무도 도착하지 못한 판 */
  unfinished: number;
  battles: number;
  wins: number;
  /** 편성의 팀 순서대로. 합류한 뒤의 전투는 합쳐진 쪽 팀에 셈 */
  teams: TrialTeam[];
}

export class FormationTrial {
  readonly stats: TrialStats;
  private state: GameState | null = null;
  private me = 0;
  /** 지금 전투의 [공격, 방어] 유닛 (수문장은 undefined) */
  private fight: [string | undefined, string | undefined] | null = null;

  constructor(
    private readonly units: readonly UnitConfig[],
    private readonly room: RoomSettings,
    readonly total: number = TRIAL_GAMES,
    /** 상대·주사위를 정하는 첫 번호. 「센 편성 찾기」는 다른 번호로 골라, 고른 뒤의 시험이 새 상대와 겨루게 함 */
    private readonly firstSeed: number = TRIAL_SEED,
  ) {
    if (units.length === 0) throw new Error('편성이 비어 있습니다');
    this.stats = { games: 0, ranks: Array.from({ length: TRIAL_PLAYERS }, () => 0), unfinished: 0, battles: 0, wins: 0, teams: units.map(() => ({ battles: 0, wins: 0, goals: 0 })) };
  }

  get done(): boolean {
    return this.stats.games >= this.total;
  }

  /** 지금까지 치른 판 수 */
  get games(): number {
    return this.stats.games;
  }

  /** 행동 하나만 나아감 (화면이 멈추지 않게 조금씩 돌림) */
  step(): void {
    if (this.done) return;
    this.state ??= this.start(this.stats.games);
    const before = this.state;
    const r = applyAction(before, botAction(before));
    this.state = r.state;
    for (const e of r.events) {
      if (e.type === 'battle-start' && e.target) {
        this.fight = [e.unit, e.target.kind === 'unit' ? e.target.id : undefined];
      } else if (e.type === 'battle-result' && this.fight) {
        const mine = this.fight.map((id) => this.teamOf(id)).find((t) => t !== undefined);
        // 무효인 전투는 세지 않음. 함께 물러난 전투는 진 것으로
        if (mine !== undefined && e.text !== '전투 무효') {
          const won = this.teamOf(e.unit) === mine;
          for (const t of [this.stats, this.stats.teams[mine]]) {
            t.battles += 1;
            if (won) t.wins += 1;
          }
        }
        // 한 전투에 결과 줄이 둘일 수 있음 (「쓰러짐」): 첫 줄만 셈
        this.fight = null;
      }
    }
    if (this.state.pending.kind === 'over' || this.state.turn.number > MAX_TURNS) this.finish(this.state);
  }

  /** 내 유닛이면 편성의 몇 번째 팀인지 */
  private teamOf(unit: string | undefined): number | undefined {
    const m = /^p(\d+)u(\d+)$/.exec(unit ?? '');
    return m && Number(m[1]) === this.me ? Number(m[2]) : undefined;
  }

  private start(game: number): GameState {
    const seed = this.firstSeed + game;
    const rng = new Rng(seed * 7919);
    this.me = game % TRIAL_PLAYERS;
    this.fight = null;
    const seats: Seat[] = Array.from({ length: TRIAL_PLAYERS }, (_, i) => {
      const other = autoFormation(rng, this.room.summonCap);
      return { kind: 'bot', name: `${i + 1}`, units: i === this.me ? structuredClone([...this.units]) : other, side: i % 2 };
    });
    return createGame(roomConfig({ ...this.room, mode: 'solo' }, seats, seed).config).state;
  }

  private finish(s: GameState): void {
    this.state = null;
    this.stats.games += 1;
    if (s.pending.kind !== 'over' || s.forfeit || !s.ranking) {
      this.stats.unfinished += 1;
      return;
    }
    const rank = s.ranking.indexOf(this.me);
    this.stats.ranks[rank] += 1;
    if (rank !== 0) return;
    const goal = s.units.find((u) => u.owner === this.me && unitDistance(s, u) === 0);
    const team = this.teamOf(goal?.id);
    if (team !== undefined) this.stats.teams[team].goals += 1;
  }
}

/** 백분율 (0판이면 0) */
export function trialRate(n: number, of: number): number {
  return of ? Math.round((n / of) * 100) : 0;
}

export type TrialGrade = 'strong' | 'normal' | 'weak';

/** 자동 편성끼리면 넷 중 한 번(25%) 이김. 판마다 운이 있어 10% 안쪽 차이는 「보통」 */
export function trialGrade(t: TrialStats): TrialGrade {
  const rate = trialRate(t.ranks[0], t.games);
  return rate >= 35 ? 'strong' : rate <= 15 ? 'weak' : 'normal';
}
