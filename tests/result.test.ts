import { describe, expect, it } from 'vitest';
import { GRAND_MARCH, applyAction, createGame, gameResult, legalActions, matchGp, rankShare, sampleConfig, simulate, timeoutAction } from '../src/rules';

describe('판 결과와 GP', () => {
  it('판당 GP = 맵 기본 GP + 10 × (인원 − 2)', () => {
    const four = simulate(sampleConfig(3, 4)).state;
    expect(matchGp(four)).toBe(four.map.baseGp + 20);
    const two = simulate({ ...sampleConfig(3, 2), map: GRAND_MARCH }).state;
    expect(matchGp(two)).toBe(GRAND_MARCH.baseGp);
  });

  it('순위 배분 100% / 70% / 50% / 그 외 30%', () => {
    expect([1, 2, 3, 4, 6].map(rankShare)).toEqual([1, 0.7, 0.5, 0.3, 0.3]);
  });

  it('끝난 판: 순위 순서, 1위는 도착(거리 0), GP는 배분 + 전투 승리 × 2', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const s = simulate(sampleConfig(seed, 4)).state;
      const rows = gameResult(s);
      expect(rows.map((r) => r.player)).toEqual(s.ranking);
      expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
      expect(rows[0].distance).toBe(0);
      const pot = matchGp(s);
      for (const r of rows) {
        expect(r.battleWins).toBe(s.players[r.player].battleWins);
        expect(r.gp).toBe(Math.floor(pot * rankShare(r.rank)) + 2 * r.battleWins);
      }
      // 2위부터는 남은 거리가 줄지 않는 순서
      for (let i = 2; i < rows.length; i++) expect(rows[i].distance).toBeGreaterThanOrEqual(rows[i - 1].distance);
    }
  });
});

describe('턴 제한 시간 대신 행동', () => {
  it('늘 규칙 안의 행동이고, 차례 시작이면 굴림 · 전투 카드는 안 냄', () => {
    for (let seed = 1; seed <= 3; seed++) {
      let s = createGame(sampleConfig(seed, 4)).state;
      for (let n = 0; n < 400 && s.pending.kind !== 'over'; n++) {
        const a = timeoutAction(s);
        expect(legalActions(s)).toContainEqual(a);
        if (s.pending.kind === 'turn') expect(a.type).toBe('roll');
        if (s.pending.kind === 'battle-card') expect(a).toEqual({ type: 'card', item: null });
        s = applyAction(s, a).state;
      }
    }
  });
});
