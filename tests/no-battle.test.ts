import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, packReplay, replayToEnd, sampleConfig, simulate, type Action } from '../src/rules';

describe('전투 없음 방', () => {
  it('상대 유닛과는 한 번도 싸우지 않고 판이 끝남 (수문장 전투만)', () => {
    let unitFights = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const r = simulate({ ...sampleConfig(seed, 4), noBattle: true }, undefined, 3000);
      expect(r.finished).toBe(true);
      expect(r.state.pending.kind).toBe('over');
      for (const e of r.events) {
        if (e.type === 'battle-start' && e.target?.kind === 'unit') unitFights++;
      }
    }
    expect(unitFights).toBe(0);
  });

  it('같은 시드라도 전투가 있는 방에서는 상대와 싸움', () => {
    let fights = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const r = simulate(sampleConfig(seed, 4), undefined, 3000);
      fights += r.events.filter((e) => e.type === 'battle-start' && e.target?.kind === 'unit').length;
    }
    expect(fights).toBeGreaterThan(0);
  });

  it('다시보기 기록에 전투 없음이 남아 같은 판으로 끝남', () => {
    const config = { ...sampleConfig(3, 3), noBattle: true };
    let state = createGame(config).state;
    const actions: Action[] = [];
    while (state.pending.kind !== 'over' && actions.length < 3000) {
      const a = botAction(state);
      actions.push(a);
      state = applyAction(state, a).state;
    }
    const rec = JSON.parse(JSON.stringify(packReplay(config, actions, '2026-12-14T00:00:00Z')));
    expect(rec.noBattle).toBe(true);
    expect(replayToEnd(rec)).toEqual(state);
  });
});
