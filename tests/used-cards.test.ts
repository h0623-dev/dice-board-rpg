import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, itemName, sampleConfig, type Action, type GameConfig, type GameEvent, type GameState } from '../src/rules';
import { countUsed, usedKinds, usedLayout, usedWhen, type UsedCard } from '../src/game/usedCards';

function sixes(seed: number): GameConfig {
  const c = sampleConfig(seed, 4);
  return { ...c, players: [...c.players, { ...c.players[0], name: '다섯' }, { ...c.players[1], name: '여섯' }] };
}

function play(config: GameConfig) {
  const start = createGame(config).state;
  let s = start;
  const actions: Action[] = [];
  const events: { e: GameEvent; turn: number; before: GameState; after: GameState; a: Action }[] = [];
  while (s.pending.kind !== 'over') {
    const a = botAction(s);
    const r = applyAction(s, a);
    for (const e of r.events) events.push({ e, turn: s.turn.number, before: s, after: r.state, a });
    actions.push(a);
    s = r.state;
  }
  return { start, actions, events, end: s };
}

const fresh = (state: GameState) => ({ at: 0, state, list: [] as UsedCard[] });

describe('쓴 카드 보기', () => {
  const games = Array.from({ length: 24 }, (_, i) => i + 1).map((seed) => play(seed % 2 ? sampleConfig(seed) : sixes(seed)));

  it('진행 기록에 적힌 카드와 빠짐없이 같음 (누가, 무엇을, 몇 턴에, 차례대로)', () => {
    let n = 0;
    for (const g of games) {
      const got = countUsed(fresh(g.start), g.actions);
      const want = g.events.filter(({ e, a }) => (e.type === 'item' && a.type === 'item' && e.text.includes(`「${itemName(a.item)}」`)) || (e.type === 'card' && a.type === 'card')).map(({ e, turn }) => `${turn} ${e.player} ${/「(.+?)」/.exec(e.text)![1]}`);
      const mine = got.list.map((u) => `${u.turn} ${u.player} ${itemName(u.item)}`);
      expect(mine).toEqual(want);
      n += mine.length;
      expect(got.state).toEqual(g.end);
    }
    expect(n).toBeGreaterThan(100);
  });

  it('손패로 낸 것과 어빌리티로 낸 것을 가림: 굴림 전 카드는 손패 수로 맞춰 봄', () => {
    const seen = { hand: 0, free: 0 };
    for (const g of games) {
      const list = countUsed(fresh(g.start), g.actions).list;
      const cards = g.events.filter(({ e }) => e.type === 'card');
      const mine = list.filter((u) => cards.some((c) => c.turn === u.turn && c.e.player === u.player && c.a.type === 'card' && c.a.item === u.item));
      for (const c of cards) {
        const u = mine.find((x) => x.turn === c.turn && x.player === c.e.player && c.a.type === 'card' && x.item === c.a.item)!;
        const left = c.after.players[u.player].hand.length - c.before.players[u.player].hand.length;
        // 같은 행동에서 카드를 받는 일이 없을 때만 셈이 맞아떨어짐
        const gained = g.events.some((x) => x.before === c.before && x.e.type === 'tile' && /획득|잃음/.test(x.e.text));
        if (!gained) expect(left).toBe(u.free ? 0 : -1);
        seen[u.free ? 'free' : 'hand']++;
      }
    }
    expect(seen.hand).toBeGreaterThan(20);
  });

  it('나눠서 세어도 한 번에 센 것과 같고, 앞서 센 것을 바꾸지 않음', () => {
    const g = games[0];
    const half = countUsed(fresh(g.start), g.actions.slice(0, 60));
    const kept = [...half.list];
    expect(countUsed(half, g.actions)).toEqual(countUsed(fresh(g.start), g.actions));
    expect(half.list).toEqual(kept);
  });

  it('종류마다 모아 최근에 쓴 것부터, 쓴 턴을 모두 적음', () => {
    const u = (player: number, item: UsedCard['item'], turn: number, free = false): UsedCard => ({ player, item, turn, free });
    const kinds = usedKinds([u(0, 'deny', 2), u(1, 'swap', 3), u(0, 'swap', 5), u(0, 'deny', 9, true)], 0);
    expect(kinds.map((k) => k.item)).toEqual(['deny', 'swap']);
    expect(usedWhen(kinds[0])).toBe('2턴, 9턴(어빌리티)에 썼어요');
    expect(usedKinds([], 0)).toEqual([]);
  });

  it('여섯이 저마다 많이 써도 가장 낮은 화면에 들어가고, 적으면 그림이 커짐', () => {
    const room = 1280 - 24 - 86 - 122 - 100;
    const most = Math.max(
      ...games.flatMap((g) => {
        const list = countUsed(fresh(g.start), g.actions).list;
        return g.end.players.map((p) => usedKinds(list, p.id).length);
      }),
    );
    expect(most).toBeLessThanOrEqual(21);
    for (const n of [0, 5, most, 21]) {
      const L = usedLayout(648, room, Array(6).fill(n));
      expect(L.h).toBeLessThanOrEqual(room);
      expect(L.cols * (L.size + 8) - 8).toBeLessThanOrEqual(648);
      L.blocks.forEach((b, i) => i && expect(b.y).toBe(L.blocks[i - 1].y + L.blocks[i - 1].h));
    }
    expect(usedLayout(648, room, [3, 4]).size).toBe(76);
    expect(usedLayout(648, room, Array(6).fill(21)).size).toBeLessThan(76);
  });
});
