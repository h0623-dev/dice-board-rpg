import { chessman } from './data/chessmen';
import {
  allied, botAction, branchPreview, combatantForUnit, currentPlayer, easyBotAction, expected, hardBotAction, keeperAt, kindAt, leadUnit, legalActions, strikes, unitById, unitDistance, unitsOf,
  type Action, type BotLevel, type GameState, type UnitState,
} from './game';
import { distanceToGoal, type TileId } from './map';
import { rollReach, stepStops } from './reach';
import { unitDanger } from './threat';
import type { TileKind } from './tiles';
import type { ChessmanDef, Slot } from './types';

/**
 * 봇의 버릇 [제안 2026-12-30]: 보통 봇과 같은 실력이되 두는 법이 저마다 다름.
 * brawler 싸움꾼 · careful 신중파 · trapper 함정꾼 · runner 달리기꾼 · spoiler 훼방꾼 · plain 보통 봇 그대로
 */
export type BotHabit = 'plain' | 'brawler' | 'careful' | 'trapper' | 'runner' | 'spoiler';

export const HABIT_NAMES: Record<BotHabit, string> = { plain: '정석파', brawler: '싸움꾼', careful: '신중파', trapper: '함정꾼', runner: '달리기꾼', spoiler: '훼방꾼' };
export const HABIT_NOTES: Record<BotHabit, string> = {
  plain: '무난하게 두어요',
  brawler: '밀려도 싸움을 걸고, 싸우러 달려와요',
  careful: '이길 싸움만 하고, 나쁜 칸은 돌아가요',
  trapper: '지나온 길에 화약과 그림자 군단을 놓아요',
  runner: '싸움은 피하고 앞만 보고 달려요',
  spoiler: '맨 앞사람만 노리고, 연막을 서둘러 뿌려요',
};

/** 버릇은 기사단(속성)을 따름: 검 싸움꾼, 성배 신중파, 지팡이 함정꾼, 원반 달리기꾼, 그림자 군단 훼방꾼, 기본형 정석파 */
export function habitOf(c: ChessmanDef): BotHabit {
  if (c.tier === 'monster' || c.id === 'bardos') return 'spoiler';
  if (c.tier === 'basic' || c.attribute === 'none') return 'plain';
  return ({ sword: 'brawler', cup: 'careful', wand: 'trapper', disk: 'runner' } as const)[c.attribute];
}

/** 이 편성으로 두는 봇의 버릇: 첫 유닛의 공격 자리 체스맨으로 (말투를 정하는 것과 같은 체스맨) */
export function habitOfUnits(units: readonly { members: readonly { chessman: string; slot: Slot }[] }[]): BotHabit {
  const lead = units[0]?.members.find((m) => m.slot === 'attack') ?? units[0]?.members[0];
  return lead ? habitOf(chessman(lead.chessman)) : 'plain';
}

/** 이 플레이어의 버릇 (봇은 합류하지 않아 판이 끝날 때까지 그대로) */
export function habitFor(s: GameState, player: number): BotHabit {
  return habitOfUnits(unitsOf(s, player));
}

type Item = Extract<Action, { type: 'item' }>;

/** 내가 걸었을 때 평균으로 얼마나 앞서나 */
export function margin(s: GameState, me: UnitState, o: UnitState): number {
  return expected(combatantForUnit(s, me, 'attacker', false, ''), 'attacker', s) - expected(combatantForUnit(s, o, 'defender', false, ''), 'defender', s);
}

/** 이 상대에게 싸움을 걸 마음 (0 이상이면 걺, 클수록 먼저) */
function appetite(s: GameState, habit: BotHabit, me: UnitState, o: UnitState, nerve?: number): number {
  const m = margin(s, me, o);
  // 사람을 닮은 봇(그림자): 그 사람이 싸움을 걸던 만큼만 밀려도 걺
  if (nerve !== undefined) return m - nerve;
  switch (habit) {
    case 'brawler':
      return m + 3;
    case 'careful':
      return m - 2;
    case 'runner':
      return -1;
    case 'spoiler': {
      const front = Math.min(...s.units.filter((u) => !allied(s, u.owner, me.owner)).map((u) => unitDistance(s, u)));
      return unitDistance(s, o) === front ? m + 5 : -1;
    }
    default:
      return m;
  }
}

function chooseTarget(s: GameState, habit: BotHabit, unitId: string, legal: Action[], nerve?: number): Action {
  const me = unitById(s, unitId);
  let best: Action = { type: 'attack', target: null };
  let score = -1e-9;
  for (const a of legal) {
    if (a.type !== 'attack' || a.target?.kind !== 'unit') continue;
    const v = appetite(s, habit, me, unitById(s, a.target.id), nerve);
    if (v > score) [best, score] = [a, v];
  }
  return best;
}

const BAD: ReadonlySet<TileKind> = new Set<TileKind>(['jail', 'curse', 'crossroads']);
/** 멈추면 다른 데로 가거나 무엇이 될지 모르는 칸 */
const MOVES_ON: ReadonlySet<TileKind> = new Set<TileKind>(['dash3', 'dash4', 'gate-green', 'gate-yellow', 'gate-blue', 'mystery', 'whim', 'crossroads', 'jail', 'curse', 'goal']);

const nasty = (s: GameState, id: TileId): boolean => BAD.has(kindAt(s, id)) || s.bombs.includes(id) || !!keeperAt(s, id);
/** 이 칸에 멈추면 걸고 싶은 상대가 있나 */
const prey = (s: GameState, habit: BotHabit, u: UnitState, at: TileId): number =>
  MOVES_ON.has(kindAt(s, at)) || s.bombs.includes(at) || keeperAt(s, at) ? -1 : Math.max(-1, ...strikes(s, u, at).optional.map((o) => appetite(s, habit, u, o)));

/** 갈림길: 늘 가까운 쪽이되, 조금(3칸까지) 돌아가더라도 싸움꾼·훼방꾼은 상대가 있는 쪽, 신중파는 나쁜 칸을 피하는 쪽 */
function chooseBranch(s: GameState, habit: BotHabit, base: Action): Action {
  const p = s.pending;
  if (p.kind !== 'branch' || base.type !== 'branch' || (habit !== 'careful' && habit !== 'brawler' && habit !== 'spoiler')) return base;
  const u = unitById(s, p.unit);
  const near = distanceToGoal(s.map, base.tile);
  const worth = (id: TileId) => {
    const stop = branchPreview(s, id);
    if (!stop) return 0;
    if (habit === 'careful') return nasty(s, stop.tile) ? -1 : 0;
    return stop.stop === 'done' && prey(s, habit, u, stop.tile) >= 0 ? 1 : 0;
  };
  let [best, score] = [base.tile, worth(base.tile)];
  for (const id of p.options) {
    if (distanceToGoal(s.map, id) - near > 3) continue;
    const v = worth(id);
    if (v > score) [best, score] = [id, v];
  }
  return { type: 'branch', tile: best };
}

/** 내 맨 앞 말은 이미 지났거나 밟을 일이 드물고, 상대는 밟을 만한 자리 (걸릴 확률의 차이가 가장 큰 곳) */
function bestTrap(s: GameState, lead: UnitState, items: Item[], blocks: boolean, least: number): Item | undefined {
  const foes = s.units.filter((u) => !allied(s, u.owner, lead.owner));
  let best: Item | undefined;
  let score = least;
  const known = new Map<TileId, number>();
  for (const a of items) {
    if (!a.tile) continue;
    let v = known.get(a.tile);
    if (v === undefined) {
      const then = blocks ? { ...s, keepers: [...s.keepers, { id: '', keeper: '', tile: a.tile }] } : s;
      const caught = (u: UnitState) => rollReach(then, u.id).tiles.find((t) => t.tile === a.tile)?.chance ?? 0;
      v = 1 - foes.reduce((miss, u) => miss * (1 - caught(u)), 1) - caught(lead) * 1.5;
      known.set(a.tile, v);
    }
    if (v > score) [best, score] = [a, v];
  }
  return best;
}

/** 「강행군」·「진형 정비」로 걸고 싶은 상대에게 딱 맞춰 가기 */
function hunt(s: GameState, habit: BotHabit, items: Item[]): Item | undefined {
  let best: Item | undefined;
  let score = 0;
  const stops = new Map<string, ReturnType<typeof stepStops>>();
  for (const a of items) {
    if ((a.item !== 'feather-leap' && a.item !== 'step-tune') || !a.unit || !a.steps || a.steps < 1) continue;
    const u = unitById(s, a.unit);
    if (u.jail > 0) continue;
    if (!stops.has(u.id)) stops.set(u.id, stepStops(s, u.id, 12));
    const at = stops.get(u.id)![a.steps - 1];
    if (at?.length !== 1 || at[0].choice || at[0].walked !== a.steps) continue;
    const v = prey(s, habit, u, at[0].tile) - (a.item === 'feather-leap' ? 2 : 0);
    if (v > score) [best, score] = [a, v];
  }
  return best;
}

function habitItem(s: GameState, habit: BotHabit, items: Item[]): Item | undefined {
  const me = currentPlayer(s);
  const lead = leadUnit(s, unitsOf(s, me));
  const of = (...ids: string[]) => ids.map((id) => items.find((a) => a.item === id)).find((a) => a);
  const foes = s.units.filter((u) => !allied(s, u.owner, me));
  const foeGauge = Math.max(0, ...foes.flatMap((u) => u.members.map((m) => m.gauge)));
  switch (habit) {
    case 'brawler':
      return hunt(s, habit, items);
    case 'careful':
      // 노려지고 있으면 정전 나팔
      return of('truce-flag') && unitDanger(s, lead.id).total >= 0.3 ? of('truce-flag') : undefined;
    case 'trapper':
      return (
        bestTrap(s, lead, items.filter((a) => a.item === 'trap-bomb'), false, 0.1) ??
        bestTrap(s, lead, items.filter((a) => a.item === 'summon-a' || a.item === 'summon-b' || a.item === 'summon-c'), true, 0.2)
      );
    case 'runner':
      return of('gale-boots') ?? items.find((a) => a.item === 'step-tune' && a.unit === lead.id && a.steps === 4);
    case 'spoiler':
      return hunt(s, habit, items) ?? (foeGauge >= 25 ? of('disrupt-50', 'disrupt-25') : undefined) ?? bestTrap(s, lead, items.filter((a) => a.item === 'trap-bomb'), false, 0.15);
    default:
      return undefined;
  }
}

/** 굴릴 말: 싸움꾼은 걸고 싶은 상대에게 닿기 쉬운 말이 있으면 그 말로 (맨 앞 말에서 6칸 안에 있는 말만) */
function chooseMover(s: GameState, habit: BotHabit, base: Action): Action {
  if (habit !== 'brawler' || base.type !== 'roll') return base;
  const mine = unitsOf(s, currentPlayer(s)).filter((u) => u.jail === 0);
  let best = base;
  let score = 0.2;
  const front = Math.min(...mine.map((u) => unitDistance(s, u)));
  for (const u of mine) {
    if (unitDistance(s, u) > front + 6) continue;
    const p = rollReach(s, u.id).tiles.reduce((sum, t) => sum + (prey(s, habit, u, t.tile) >= 0 ? t.chance : 0), 0);
    if (p > score) [best, score] = [{ type: 'roll', unit: u.id }, p];
  }
  return best;
}

/** 버릇대로 한 수. 늘 legalActions() 안에서 고르고, 같은 상태면 늘 같은 수. 앞으로 나올 주사위를 엿보지 않음 */
export function habitBotAction(s: GameState, habit?: BotHabit, nerve?: number): Action {
  const p = s.pending;
  const base = botAction(s);
  if (p.kind === 'over') return base;
  const h = habit ?? habitFor(s, p.player);
  if (p.kind === 'attack' && (h !== 'plain' || nerve !== undefined)) return chooseTarget(s, h, p.unit, legalActions(s), nerve);
  if (h === 'plain') return base;
  if (p.kind === 'branch') return chooseBranch(s, h, base);
  // 어빌리티는 모두 바로 씀. 전투 카드는 보통 봇과 같게
  if (p.kind !== 'turn' || base.type === 'ability') return base;
  const items = legalActions(s).filter((a): a is Item => a.type === 'item');
  return habitItem(s, h, items) ?? chooseMover(s, h, base);
}

export function botActionFor(level: BotLevel | undefined): (s: GameState) => Action {
  return level === 'easy' ? easyBotAction : level === 'hard' ? hardBotAction : level === 'habit' ? (s) => habitBotAction(s) : botAction;
}
