import { describe, expect, it } from 'vitest';
import { ITEMS, applyAction, botAction, createGame, sampleConfig, unitById, type GameEvent, type GameState } from '../src/rules';
import { logText } from '../src/game/logText';

describe('진행 기록에 적는 글', () => {
  it('상대가 받은 카드 이름은 나오지 않고 장 수만, 내 것은 그대로', () => {
    const masked = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      const made = createGame(sampleConfig(seed, 4));
      const check = (e: GameEvent, before: GameState | null, s: GameState) => {
        expect(logText(e, s, () => true)).toBe(e.text);
        const t = logText(e, s, () => false);
        if (e.type !== 'setup' && e.type !== 'tile') return expect(t).toBe(e.text);
        // 밟아서 터진 화약은 모두가 보는 일이라 이름이 나와도 됨
        const names = ITEMS.filter((i) => i.id !== 'trap-bomb' || !t.startsWith('💥')).map((i) => i.name);
        for (const n of names) expect(t).not.toContain(n);
        if (t === e.text) return;
        masked.add(t.replace(/^.* 시작/, '시작').replace(/:.*/, ''));
        const n = Number(/(\d+)장/.exec(t)![1]);
        if (e.type === 'setup') expect(n).toBe(3);
        else {
          const pid = unitById(s, e.unit!).owner;
          expect(n).toBeGreaterThan(0);
          // 받은 장 수가 손패가 늘어난 만큼 (같은 걸음에서 카드를 쓰지 않았을 때)
          const [h0, h1] = [before!.players[pid].hand.length, s.players[pid].hand.length];
          if (h1 > h0) expect(n).toBeGreaterThanOrEqual(h1 - h0);
        }
      };
      for (const e of made.events) check(e, null, made.state);
      let s = made.state;
      for (let i = 0; i < 2000 && s.pending.kind !== 'over'; i++) {
        const r = applyAction(s, botAction(s));
        for (const e of r.events) check(e, s, r.state);
        s = r.state;
      }
    }
    expect([...masked].sort()).toEqual(['보물상자', '시작 카드 3장', '축복의 칸']);
  });
});
