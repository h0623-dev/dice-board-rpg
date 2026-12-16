import { applyAction } from './engine';
import { legalActions } from './legal';
import { currentPlayer, playerDistance } from './query';
import type { Action, GameState } from './state';
import { botAction, easyBotAction, type BotLevel } from './bot';

/** 머릿속으로 굴려 볼 판 수와 턴 수 */
export const HARD_TUNING = { rollouts: 16, horizon: 12, gauge: 3 };
/** 한 번에 비교할 후보 수 (너무 많으면 앞에서부터) */
const MAX_CANDIDATES = 8;

function hash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** 판이 끝났으면 순위로, 아니면 상대 중 가장 가까운 남은 칸과 내 남은 칸의 차이로 셈 (클수록 좋음) */
function evaluate(s: GameState, me: number): number {
  if (s.pending.kind === 'over') {
    const rank = s.ranking?.indexOf(me) ?? 0;
    return rank === 0 ? 1000 : -100 * rank;
  }
  const mine = playerDistance(s, me);
  const best = Math.min(...s.players.filter((p) => p.id !== me).map((p) => playerDistance(s, p.id)));
  // 어빌리티 게이지도 조금 값침 (모아 둔 게이지는 나중 칸 수)
  const members = s.units.filter((u) => u.owner === me).flatMap((u) => u.members);
  const gauge = members.reduce((n, m) => n + m.gauge, 0) / Math.max(1, members.length) / 100;
  return best - mine + HARD_TUNING.gauge * gauge;
}

function rollout(start: GameState, me: number, seed: number): number {
  // 진짜 주사위를 미리 보지 않도록 상상 속 난수를 따로 씀
  let s: GameState = { ...start, rng: seed, rigged: [] };
  const until = start.turn.number + HARD_TUNING.horizon;
  for (let guard = 0; guard < 400 && s.pending.kind !== 'over' && s.turn.number < until; guard++) s = applyAction(s, botAction(s)).state;
  return evaluate(s, me);
}

/**
 * 어려운 봇 [제안 2026-12-17]: 차례 시작(어빌리티·아이템·굴릴 유닛)과 공격 상대 고르기에서
 * 할 수 있는 수마다 앞으로 몇 턴을 여러 번 상상해 보고 평균이 가장 좋은 수를 고름.
 * 상상할 때는 실제 판의 난수 대신 따로 만든 난수를 쓰므로 앞으로 나올 주사위를 엿보지 않음.
 * 같은 상태면 늘 같은 수를 고름. 그 밖(갈림길·전투 카드)은 보통 봇과 같음.
 */
export function hardBotAction(s: GameState): Action {
  const p = s.pending;
  if (p.kind !== 'turn' && p.kind !== 'attack') return botAction(s);
  const legal = legalActions(s);
  if (legal.length <= 1) return legal[0] ?? botAction(s);
  const me = 'player' in p ? p.player : currentPlayer(s);
  const base = botAction(s);
  const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
  // 같은 종류(행동·카드·유닛)는 하나만 비교해 계산을 줄임 (칸·칸 수만 다른 변형은 보통 봇 기준을 따름)
  const kind = (a: Action) => `${a.type}|${'item' in a ? a.item : ''}|${'unit' in a ? a.unit : ''}|${a.type === 'attack' ? JSON.stringify(a.target) : ''}`;
  const seen = new Set([kind(base)]);
  const candidates = [base];
  for (const a of legal) {
    if (candidates.length >= MAX_CANDIDATES) break;
    if (seen.has(kind(a))) continue;
    seen.add(kind(a));
    candidates.push(a);
  }
  const key = hash(`${s.turn.number}|${s.turn.index}|${p.kind}|${s.units.map((u) => u.tile).join(',')}|${s.rng}`);
  let best = base;
  let bestScore = -Infinity;
  for (const a of candidates) {
    let next: GameState;
    try {
      next = applyAction(s, a).state;
    } catch {
      continue;
    }
    let sum = 0;
    // 모든 후보가 같은 상상 난수들로 겨룸 (공정하게 비교)
    for (let k = 0; k < HARD_TUNING.rollouts; k++) sum += rollout(next, me, (key + k * 7919) >>> 0);
    // 같으면 보통 봇의 수를 둠
    const score = sum / HARD_TUNING.rollouts + (same(a, base) ? 0.01 : 0);
    if (score > bestScore) {
      best = a;
      bestScore = score;
    }
  }
  return best;
}

export function botActionFor(level: BotLevel | undefined): (s: GameState) => Action {
  return level === 'easy' ? easyBotAction : level === 'hard' ? hardBotAction : botAction;
}
