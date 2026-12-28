import { autoFormation, formationProblems, type RoomSettings } from './lobby';
import type { UnitConfig } from './game/setup';
import { Rng } from './rng';
import { FormationTrial, TRIAL_GAMES } from './trial';

/**
 * 센 편성 찾기 [제안 2026-12-28]: 쓸 수 있는 카드로 편성을 여러 개 만들어 봇끼리 겨루고, 잘한 것만 남겨 더 겨룸.
 * 마지막에 남은 하나는 「편성 시험」과 똑같은 100판을 새로 치러, 운으로 뽑힌 편성의 값이 부풀지 않게 함.
 */
/** 처음에 만들어 보는 편성 수 (지금 편성도 한 자리) */
export const SEARCH_CANDIDATES = 16;
/** 단계마다 남기는 편성 수와 그때까지 치르는 판 수 (모든 편성이 같은 상대를 만남) */
const ROUNDS = [
  { keep: SEARCH_CANDIDATES, games: 6 },
  { keep: 5, games: 16 },
  { keep: 2, games: 36 },
] as const;
/** 순위 점수: 1위만 세면 적은 판으로는 가리기 어려워 2·3위도 조금 셈 */
const RANK_SCORE = [1, 0.4, 0.15, 0] as const;

export interface SearchResult {
  units: UnitConfig[];
  /** 마지막 시험 (「편성 시험」과 같은 100판) */
  trial: FormationTrial;
  /** 지금 편성이 그대로 뽑혔는지 */
  same: boolean;
}

interface Candidate {
  units: UnitConfig[];
  key: string;
  trial: FormationTrial;
}

/** 팀·자리 순서와 상관없이 같은 편성인지 가리는 열쇠 */
export function formationKey(units: readonly UnitConfig[]): string {
  return units
    .map((u) => u.members.map((m) => `${m.slot}:${m.chessman}`).sort().join('+'))
    .sort()
    .join('/');
}

function score(t: FormationTrial): number {
  return t.stats.games ? t.stats.ranks.reduce((sum, n, i) => sum + n * RANK_SCORE[i], 0) / t.stats.games : 0;
}

export class FormationSearch {
  /** 모두 몇 판을 치를지 */
  readonly total: number;
  /** 지금 단계: 0·1·2 = 겨루기, 3 = 마지막 시험 */
  stage = 0;
  private pool: Candidate[];
  private at = 0;
  private played = 0;
  private final: FormationTrial | null = null;
  private readonly currentKey: string | null;

  constructor(
    private readonly room: RoomSettings,
    seed: number,
    o: { allowed?: ReadonlySet<string>; current?: readonly UnitConfig[] } = {},
  ) {
    const rng = new Rng(seed);
    const firstSeed = 100_000 + (Math.abs(Math.floor(seed)) % 9000) * 100;
    const found = new Map<string, Candidate>();
    const add = (units: UnitConfig[]) => {
      const key = formationKey(units);
      if (units.length && !found.has(key)) found.set(key, { units, key, trial: new FormationTrial(units, room, ROUNDS[ROUNDS.length - 1].games, firstSeed) });
    };
    const usable = (o.current ?? []).every((u) => u.members.every((m) => !o.allowed || o.allowed.has(m.chessman)));
    const current = o.current && usable && !formationProblems(o.current, room.summonCap).length ? o.current : null;
    this.currentKey = current ? formationKey(current) : null;
    if (current) add(structuredClone([...current]));
    // 카드가 적으면 같은 편성이 거듭 나오므로 몇 번 더 해 보고 멈춤
    for (let i = 0; i < SEARCH_CANDIDATES * 4 && found.size < SEARCH_CANDIDATES; i++) add(autoFormation(rng, room.summonCap, o.allowed));
    this.pool = [...found.values()];
    if (!this.pool.length) throw new Error('쓸 수 있는 카드가 없습니다');
    this.total = TRIAL_GAMES + ROUNDS.reduce((sum, r, i) => sum + Math.min(r.keep, this.pool.length) * (r.games - (i ? ROUNDS[i - 1].games : 0)), 0);
  }

  get done(): boolean {
    return !!this.final?.done;
  }

  /** 지금까지 치른 판 수 */
  get games(): number {
    return this.played + (this.final?.stats.games ?? 0);
  }

  /** 겨루는 편성 수 */
  get candidates(): number {
    return this.pool.length;
  }

  /** 지금까지 가장 잘한 편성 */
  get best(): UnitConfig[] {
    return this.pool.reduce((a, b) => (score(b.trial) > score(a.trial) ? b : a)).units;
  }

  get result(): SearchResult | null {
    return this.done ? { units: this.pool[0].units, trial: this.final!, same: this.pool[0].key === this.currentKey } : null;
  }

  /** 행동 하나만 나아감 */
  step(): void {
    if (this.final) return this.final.step();
    const c = this.pool[this.at];
    const before = c.trial.stats.games;
    c.trial.step();
    this.played += c.trial.stats.games - before;
    if (c.trial.stats.games < ROUNDS[this.stage].games) return;
    this.at += 1;
    if (this.at < this.pool.length) return;
    // 한 단계가 끝남: 점수 순으로 줄이고 다음 단계로 (같으면 앞에 있던 것)
    this.at = 0;
    this.stage += 1;
    this.pool = this.pool.sort((a, b) => score(b.trial) - score(a.trial)).slice(0, ROUNDS[this.stage]?.keep ?? 1);
    if (this.stage === ROUNDS.length) this.final = new FormationTrial(this.pool[0].units, this.room);
  }
}
