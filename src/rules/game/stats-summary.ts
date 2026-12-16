// 판 요약 [제안]: 처음 설정 + 행동 목록을 다시 돌려 플레이어마다 기록을 셈 (결과 창 「판 요약」)
import { applyAction } from './engine';
import { currentPlayer, playerDistance } from './query';
import { createGame, type GameConfig } from './setup';
import type { Action, GameState } from './state';

export interface PlayerSummary {
  player: number;
  /** 싸운 전투 (공격 + 방어, 수문장 포함) */
  battles: number;
  /** 한 번의 전투에서 낸 가장 높은 최종값 */
  bestTotal: number;
  /** 낸 아이템·전투 카드 수 */
  cards: number;
  /** 쓴 어빌리티 수 */
  abilities: number;
  /** 이동 주사위로 나아간 칸 수 합 */
  steps: number;
  /** 주사위 운 [제안]: 굴린 이동·전투 주사위 눈이 가장 낮음(0)~가장 높음(100) 사이 어디였는지의 평균. 50이 보통, 굴린 적 없으면 null */
  luck: number | null;
  /** 운을 셈한 주사위 개수 */
  dice: number;
}

/** 여러 플레이어(한 기기의 사람들)의 운을 주사위 개수로 묶어 평균. 굴린 적 없으면 null */
export function luckFor(sum: readonly PlayerSummary[], players: readonly number[]): number | null {
  let total = 0;
  let n = 0;
  for (const p of sum) if (players.includes(p.player) && p.luck !== null) { total += p.luck * p.dice; n += p.dice; }
  return n ? Math.round(total / n) : null;
}

/** 주사위 한 개의 운: 1 → 0, 가장 높은 눈 → 1 */
function luckOf(face: number, sides: number): number {
  return sides > 1 ? (face - 1) / (sides - 1) : 0.5;
}

function actor(s: GameState): number {
  const p = s.pending;
  return 'player' in p ? p.player : currentPlayer(s);
}

export function gameSummary(config: GameConfig, actions: readonly Action[]): PlayerSummary[] {
  let state = createGame(config).state;
  const out: PlayerSummary[] = state.players.map((p) => ({ player: p.id, battles: 0, bestTotal: 0, cards: 0, abilities: 0, steps: 0, luck: null, dice: 0 }));
  const luckSum = state.players.map(() => 0);
  const addLuck = (p: number | undefined, dice: readonly number[] | undefined, sides: number) => {
    if (p === undefined || !dice) return;
    for (const d of dice) {
      luckSum[p] += luckOf(d, sides);
      out[p].dice += 1;
    }
  };
  const ownerOf = (s: GameState, unit?: string) => (unit ? s.units.find((u) => u.id === unit)?.owner : undefined);
  // 지금 전투의 [공격 쪽, 방어 쪽] 플레이어 (수문장은 undefined)
  let fight: [number | undefined, number | undefined] = [undefined, undefined];
  for (const a of actions) {
    if (state.pending.kind === 'over') break;
    const who = actor(state);
    if ((a.type === 'item' || a.type === 'card') && a.item) out[who].cards += 1;
    if (a.type === 'ability') out[who].abilities += 1;
    const before = state;
    const r = applyAction(state, a);
    for (const e of r.events) {
      if (e.type === 'battle-start' && e.target) {
        const atk = ownerOf(before, e.unit) ?? ownerOf(r.state, e.unit);
        const def = e.target.kind === 'unit' ? (ownerOf(before, e.target.id) ?? ownerOf(r.state, e.target.id)) : undefined;
        fight = [atk, def];
        for (const p of fight) if (p !== undefined) out[p].battles += 1;
      }
      if (e.type === 'battle-roll' && e.roll) {
        const [atk, def] = fight;
        if (atk !== undefined) out[atk].bestTotal = Math.max(out[atk].bestTotal, e.roll.attacker.total);
        if (def !== undefined) out[def].bestTotal = Math.max(out[def].bestTotal, e.roll.defender.total);
        addLuck(atk, e.roll.attacker.dice, 6);
        addLuck(def, e.roll.defender.dice, 6);
      }
      if (e.type === 'move-roll' && e.steps) {
        const o = ownerOf(before, e.unit);
        if (o !== undefined) out[o].steps += e.steps;
      }
      if (e.type === 'move-roll' && e.dice && e.sides) addLuck(ownerOf(before, e.unit), e.dice, e.sides);
    }
    state = r.state;
  }
  for (const o of out) o.luck = o.dice ? Math.round((luckSum[o.player] / o.dice) * 100) : null;
  return out;
}

export interface DistanceTimeline {
  /** 점마다 몇 바퀴째가 끝난 때인지 (0 = 판 시작, 마지막은 판이 끝난 때) */
  rounds: number[];
  /** dist[플레이어][점] = 그때 도착까지 남은 칸 (가장 가까운 체스맨) */
  dist: number[][];
}

/** 남은 칸 흐름 [제안 2026-12-17]: 판 시작, 바퀴가 바뀔 때마다, 판 끝에 남은 칸을 적음 */
export function distanceTimeline(config: GameConfig, actions: readonly Action[]): DistanceTimeline {
  let state = createGame(config).state;
  const rounds: number[] = [];
  const dist: number[][] = state.players.map(() => []);
  const mark = (round: number) => {
    rounds.push(round);
    state.players.forEach((p, i) => {
      const d = playerDistance(state, p.id);
      const prev = dist[i][dist[i].length - 1];
      dist[i].push(Number.isFinite(d) ? d : (prev ?? 0));
    });
  };
  mark(0);
  let dirty = true;
  for (const a of actions) {
    if (state.pending.kind === 'over') break;
    const before = state.turn.round;
    state = applyAction(state, a).state;
    dirty = true;
    if (state.turn.round !== before) {
      mark(before);
      dirty = false;
    }
  }
  // 판 끝 (바퀴 도중에 끝났으면 그 바퀴), 행동이 하나도 없으면 시작점만 두 번
  if (dirty) mark(Math.max(state.turn.round, 1));
  return { rounds, dist };
}
