import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, sampleConfig } from '../src/rules';
import { actionText, advice } from '../src/game/advice';

describe('봇에게 물어보기', () => {
  it('판 내내 모든 행동을 한국어 한 줄로', () => {
    const kinds = new Set<string>();
    for (const seed of [1, 2, 3]) {
      let s = createGame(sampleConfig(seed, 4)).state;
      for (let i = 0; i < 3000 && s.pending.kind !== 'over'; i++) {
        const a = botAction(s);
        const t = actionText(s, a);
        kinds.add(a.type);
        expect(t.length).toBeGreaterThan(3);
        expect(t).not.toMatch(/[A-Za-z]|undefined/);
        expect(advice(s)).toBe(`봇이라면: ${t}`);
        s = applyAction(s, a).state;
      }
      expect(advice(s)).toBeNull();
    }
    expect(kinds.has('roll')).toBe(true);
  });
});
