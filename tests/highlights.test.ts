import { describe, expect, it } from 'vitest';
import { botAction, gameHighlights, sampleConfig, simulate, type Action } from '../src/rules';

const play = (seed: number, players = 4) => {
  const config = sampleConfig(seed, players);
  const actions: Action[] = [];
  const run = simulate(config, (st) => { const a = botAction(st); actions.push(a); return a; });
  return { config, actions, state: run.state };
};

describe('이 판의 명장면', () => {
  it('최대 4줄, 같은 판이면 같은 결과', () => {
    const seen: string[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const { config, actions } = play(seed);
      const h = gameHighlights(config, actions);
      expect(h.length).toBeLessThanOrEqual(4);
      expect(gameHighlights(config, actions)).toEqual(h);
      for (const line of h) expect(line).not.toMatch(/undefined|NaN|\?/);
      seen.push(...h);
    }
    // 여러 판이면 전투·이동 명장면이 적어도 하나씩 나옴
    expect(seen.some((l) => l.includes('큰 승리'))).toBe(true);
    expect(seen.some((l) => l.includes('칸 전진'))).toBe(true);
  });

  it('행동이 없으면 빈 목록', () => {
    expect(gameHighlights(sampleConfig(1, 4), [])).toEqual([]);
  });
});
