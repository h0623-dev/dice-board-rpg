import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, gameHighlights, sampleConfig, simulate, type Action } from '../src/rules';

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
      for (const line of h) {
        expect(line.text).not.toMatch(/undefined|NaN|\?/);
        if (line.at !== null) {
          expect(line.at).toBeGreaterThanOrEqual(0);
          expect(line.at).toBeLessThan(actions.length);
        }
        // 턴이 적힌 장면은 그 턴이 시작된 자리
        const turn = /^(\d+)턴/.exec(line.text)?.[1];
        if (turn && line.at !== null) {
          let st = createGame(config).state;
          for (let i = 0; i < line.at; i++) st = applyAction(st, actions[i]).state;
          expect(st.turn.number).toBe(Number(turn));
        }
      }
      seen.push(...h.map((l) => l.text));
    }
    // 여러 판이면 전투·이동 명장면이 적어도 하나씩 나옴
    expect(seen.some((l) => l.includes('큰 승리'))).toBe(true);
    expect(seen.some((l) => l.includes('칸 전진'))).toBe(true);
  });

  it('행동이 없으면 빈 목록', () => {
    expect(gameHighlights(sampleConfig(1, 4), [])).toEqual([]);
  });
});

describe('수훈 팀', () => {
  it('전투 결과마다 이긴 유닛이 적히고, 가장 많이 이긴 유닛의 승수와 같음', () => {
    let found = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { config, actions } = play(seed);
      let st = createGame(config).state;
      const wins = new Map<string, number>();
      let results = 0;
      for (const a of actions) {
        const r = applyAction(st, a);
        for (const e of r.events) {
          if (e.type !== 'battle-result') continue;
          if (/승리 \(/.test(e.text)) results++;
          if (e.unit) wins.set(e.unit, (wins.get(e.unit) ?? 0) + 1);
        }
        st = r.state;
      }
      // 수문장이 이긴 판정만 유닛이 없음
      const unitWins = [...wins.values()].reduce((n, v) => n + v, 0);
      expect(unitWins).toBeLessThanOrEqual(results);
      expect(unitWins).toBe(st.players.reduce((n, p) => n + p.battleWins, 0));
      const line = gameHighlights(config, actions).find((h) => h.text.startsWith('수훈 팀'));
      const top = Math.max(0, ...wins.values());
      if (line) {
        found++;
        expect(line.text).toContain(`(전투 ${top}승)`);
      } else expect(top < 2 || gameHighlights(config, actions).length === 4).toBe(true);
    }
    expect(found).toBeGreaterThan(0);
  });
});
