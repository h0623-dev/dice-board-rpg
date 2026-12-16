import { describe, expect, it } from 'vitest';
import { botAction, distanceTimeline, sampleConfig, simulate, playerDistance, MAPS, type Action } from '../src/rules';
import { distanceToGoal } from '../src/rules/map';

describe('남은 칸 흐름', () => {
  for (const seed of [1, 2, 3]) {
    it(`판 시작부터 끝까지 바퀴마다 점을 찍음 (시드 ${seed})`, () => {
      const config = sampleConfig(seed, 4);
      const actions: Action[] = [];
      const run = simulate(config, (st) => { const a = botAction(st); actions.push(a); return a; });
      const t = distanceTimeline(config, actions);
      expect(t.rounds[0]).toBe(0);
      for (let i = 1; i < t.rounds.length; i++) expect(t.rounds[i]).toBeGreaterThan(t.rounds[i - 1]);
      expect(t.rounds[t.rounds.length - 1]).toBe(run.state.turn.round);
      const start = distanceToGoal(config.map ?? MAPS[0], (config.map ?? MAPS[0]).start);
      for (const d of t.dist) {
        expect(d).toHaveLength(t.rounds.length);
        expect(d[0]).toBe(start);
        for (const v of d) expect(Number.isFinite(v)).toBe(true);
      }
      run.state.players.forEach((p, i) => {
        const now = playerDistance(run.state, p.id);
        if (Number.isFinite(now)) expect(t.dist[i][t.rounds.length - 1]).toBe(now);
      });
      if (run.state.pending.kind === 'over' && !run.state.forfeit) expect(Math.min(...t.dist.map((d) => d[d.length - 1]))).toBe(0);
    });
  }
});
