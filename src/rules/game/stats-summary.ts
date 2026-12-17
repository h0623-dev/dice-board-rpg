// 판 요약 [제안]: 처음 설정 + 행동 목록을 다시 돌려 플레이어마다 기록을 셈 (결과 창 「판 요약」)
import { chessman } from '../data/chessmen';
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
  /** 점마다 그때까지 지난 행동 수 (다시보기에서 그 자리로 가는 데 씀) */
  at: number[];
  /** 전투마다 몇 바퀴째였는지와 이긴 플레이어 (수문장이 이기거나 무효면 null) [제안 2026-12-17] */
  battles: { round: number; winner: number | null }[];
}

/** 남은 칸 흐름 [제안 2026-12-17]: 판 시작, 바퀴가 바뀔 때마다, 판 끝에 남은 칸을 적음 */
export function distanceTimeline(config: GameConfig, actions: readonly Action[]): DistanceTimeline {
  let state = createGame(config).state;
  const rounds: number[] = [];
  const dist: number[][] = state.players.map(() => []);
  const at: number[] = [];
  const battles: { round: number; winner: number | null }[] = [];
  let done = 0;
  const mark = (round: number) => {
    rounds.push(round);
    at.push(done);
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
    const r = applyAction(state, a);
    state = r.state;
    done += 1;
    for (const e of r.events) {
      if (e.type !== 'battle-result' || e.text === '전투 무효' || e.text.endsWith('쓰러짐')) continue;
      const owner = e.unit ? state.units.find((u) => u.id === e.unit)?.owner : undefined;
      battles.push({ round: before, winner: owner ?? null });
    }
    dirty = true;
    if (state.turn.round !== before) {
      mark(before);
      dirty = false;
    }
  }
  // 판 끝 (바퀴 도중에 끝났으면 그 바퀴), 행동이 하나도 없으면 시작점만 두 번
  if (dirty) mark(Math.max(state.turn.round, 1));
  return { rounds, dist, at, battles };
}

export interface Highlight {
  text: string;
  /** 다시보기를 시작할 자리 (그 턴이 시작된 행동 번호). 장면이 없는 줄은 null */
  at: number | null;
}

/** 이 판의 명장면 [제안 2026-12-17]: 가장 크게 이긴 전투, 한 번에 가장 멀리 간 이동, 꼴찌에서 1위, 운이 가장 좋았던 사람. 최대 4줄 */
export function gameHighlights(config: GameConfig, actions: readonly Action[]): Highlight[] {
  let state = createGame(config).state;
  const nameOf = (s: GameState, unit?: string) => {
    const o = unit ? s.units.find((u) => u.id === unit)?.owner : undefined;
    return o === undefined ? null : s.players[o].name;
  };
  let fight: { turn: number; at: number; atk: string; def: string } | null = null;
  let big: { turn: number; at: number; win: string; lose: string; a: number; b: number } | null = null;
  let far: { turn: number; at: number; who: string; steps: number } | null = null;
  let turnStart = 0;
  let turnOf = state.turn.number;
  /** 유닛별 전투 승 (수훈 팀) */
  const wins = new Map<string, number>();
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i];
    if (state.pending.kind === 'over') break;
    const before = state;
    if (i > 0 && before.turn.number !== turnOf) turnStart = i;
    turnOf = before.turn.number;
    const r = applyAction(state, a);
    for (const e of r.events) {
      if (e.type === 'battle-start' && e.target) {
        const atk = nameOf(before, e.unit) ?? '?';
        // 수문장 이름: 「→ 그림자 군단 녹슨 투구벌레(방어 2)」에서 묶음 이름과 괄호를 뺌
        const keeper = e.target.kind === 'keeper' ? (/→ (.+)$/.exec(e.text)?.[1] ?? '수문장').replace(/\s*\(.*\)$/, '').replace(/^그림자 군단 /, '') : null;
        const def = keeper ?? nameOf(before, e.target.id) ?? '?';
        fight = { turn: before.turn.number, at: turnStart, atk, def };
      }
      if (e.type === 'battle-roll' && e.roll && fight && !e.roll.voided && !e.roll.mutualRuin) {
        const [x, y] = [e.roll.attacker.total, e.roll.defender.total];
        if (x !== y && (!big || Math.abs(x - y) > Math.abs(big.a - big.b))) {
          big = x > y ? { turn: fight.turn, at: fight.at, win: fight.atk, lose: fight.def, a: x, b: y } : { turn: fight.turn, at: fight.at, win: fight.def, lose: fight.atk, a: y, b: x };
        }
      }
      if (e.type === 'battle-result' && e.unit) wins.set(e.unit, (wins.get(e.unit) ?? 0) + 1);
      if (e.type === 'move-roll' && e.steps && (!far || e.steps > far.steps)) {
        const who = nameOf(before, e.unit);
        if (who) far = { turn: before.turn.number, at: turnStart, who, steps: e.steps };
      }
    }
    state = r.state;
  }
  const out: Highlight[] = [];
  if (big && big.a - big.b >= 3) out.push({ text: `${big.turn}턴 · 큰 승리 — ${big.win} ${big.a} : ${big.b} ${big.lose}`, at: big.at });
  if (far && far.steps >= 6) out.push({ text: `${far.turn}턴 · ${far.who}, 한 번에 ${far.steps}칸 전진`, at: far.at });
  // 꼴찌에서 1위: 개인전에서 1위가 판 중간에 가장 뒤였던 바퀴
  const teams = new Set(state.players.map((p) => p.alliance)).size < state.players.length;
  const winner = state.ranking?.[0];
  if (!teams && winner !== undefined && state.players.length >= 3 && !state.forfeit) {
    const t = distanceTimeline(config, actions);
    // 3바퀴째부터, 가장 늦게 꼴찌였던 때
    for (let i = t.rounds.length - 2; i >= 1 && t.rounds[i] >= 3; i--) {
      const mine = t.dist[winner][i];
      if (t.dist.every((d, p) => p === winner || d[i] < mine)) {
        // 꼴찌였던 바퀴가 끝난 자리부터 (역전하는 모습)
        out.push({ text: `${state.players[winner].name}, ${t.rounds[i]}바퀴째 꼴찌였지만 1위로 역전`, at: t.at[i] });
        break;
      }
    }
  }
  // 수훈 팀 [제안 2026-12-17]: 전투를 가장 많이 이긴 유닛 (2승 이상, 같으면 먼저 이룬 쪽)
  const best = [...wins].sort((x, y) => y[1] - x[1])[0];
  const unit = best && best[1] >= 2 ? state.units.find((u) => u.id === best[0]) : undefined;
  if (unit && best) out.push({ text: `수훈 팀 · ${state.players[unit.owner].name}의 ${unit.members.map((m) => chessman(m.chessman).name).join('·')} (전투 ${best[1]}승)`, at: null });
  const sum = gameSummary(config, actions);
  const lucky = sum.filter((p) => p.luck !== null && p.dice >= 8).sort((a, b) => b.luck! - a.luck!)[0];
  if (lucky && lucky.luck! >= 60) out.push({ text: `운이 가장 좋았던 사람 · ${state.players[lucky.player].name} (운 ${lucky.luck})`, at: null });
  return out.slice(0, 4);
}
