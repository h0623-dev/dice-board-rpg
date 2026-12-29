// 쓴 카드 보기 [제안 2026-12-29]: 이 판에서 사람마다 어떤 아이템 카드를 언제 썼는지.
// 모두가 본 일만 셈함 (지금 손패·받은 카드·저주로 잃은 카드는 적지 않음). 화면은 usedPanel.ts
import { applyAction, type Action, type GameState, type ItemId } from '../rules';

export interface UsedCard {
  player: number;
  item: ItemId;
  turn: number;
  /** 손패가 아니라 어빌리티 효과로 낸 카드 */
  free: boolean;
}

/** 이 행동으로 쓴 카드. 카드를 쓴 것이 아니면 null */
export function usedBy(s: GameState, a: Action): UsedCard | null {
  const p = s.pending;
  if (p.kind === 'over') return null;
  if (a.type === 'item') return { player: p.player, item: a.item, turn: s.turn.number, free: false };
  if (a.type !== 'card' || a.item === null || p.kind !== 'battle-card') return null;
  // 카드형 어빌리티가 걸려 있으면 규칙이 손패보다 그것을 먼저 씀
  const id = p.side === 'attacker' ? s.battle?.attacker : s.battle?.target.id;
  const free = !!s.units.find((u) => u.id === id)?.effects.some((e) => e.type === 'battle-card' && e.item === a.item);
  return { player: p.player, item: a.item, turn: s.turn.number, free };
}

/** 판 처음부터 다시 돌려 모은 것. 이미 센 데(from)가 있으면 거기부터 */
export interface UsedCount {
  /** 여기까지 센 행동 수 */
  at: number;
  state: GameState;
  list: UsedCard[];
}

export function countUsed(from: UsedCount, actions: readonly Action[]): UsedCount {
  let state = from.state;
  const list = [...from.list];
  for (const a of actions.slice(from.at)) {
    const u = usedBy(state, a);
    if (u) list.push(u);
    state = applyAction(state, a).state;
  }
  return { at: actions.length, state, list };
}

export interface UsedKind {
  item: ItemId;
  turns: { turn: number; free: boolean }[];
}

/** 한 사람이 쓴 카드를 종류마다 모음. 가장 최근에 쓴 것부터 */
export function usedKinds(list: readonly UsedCard[], player: number): UsedKind[] {
  const out = new Map<ItemId, UsedKind>();
  for (const u of list) {
    if (u.player !== player) continue;
    const k = out.get(u.item) ?? { item: u.item, turns: [] };
    k.turns.push({ turn: u.turn, free: u.free });
    // 다시 쓰면 맨 뒤로 옮김
    out.delete(u.item);
    out.set(u.item, k);
  }
  return [...out.values()].reverse();
}

/** 「3턴, 9턴(어빌리티)에 썼어요」 */
export function usedWhen(k: UsedKind): string {
  return `${k.turns.map((t) => `${t.turn}턴${t.free ? '(어빌리티)' : ''}`).join(', ')}에 썼어요`;
}

const HEAD = 46;
export const USED_GAP = 8;
const SIZES = [76, 64, 54, 44];

/** 사람마다 카드가 몇 줄인지에 맞춰, 화면에 들어가는 가장 큰 카드 크기를 고름 */
export function usedLayout(inner: number, room: number, kinds: readonly number[]): { size: number; cols: number; blocks: { y: number; h: number }[]; h: number } {
  const plan = (size: number) => {
    const cols = Math.floor((inner + USED_GAP) / (size + USED_GAP));
    let y = 0;
    const blocks = kinds.map((n) => {
      const h = HEAD + Math.max(1, Math.ceil(n / cols)) * (size + USED_GAP) + 6;
      const b = { y, h };
      y += h;
      return b;
    });
    return { size, cols, blocks, h: y };
  };
  return SIZES.map(plan).find((p) => p.h <= room) ?? plan(SIZES[SIZES.length - 1]);
}
