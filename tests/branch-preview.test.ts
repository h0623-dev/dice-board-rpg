import { describe, expect, it } from 'vitest';
import { applyAction, botAction, branchPreview, createGame, sampleConfig, unitById, type GameState } from '../src/rules';

describe('갈림길 미리보기', () => {
  it('고른 길로 실제로 움직인 칸과 같음', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40 && checked < 60; seed++) {
      let s: GameState = createGame(sampleConfig(seed, 4)).state;
      for (let n = 0; n < 2000 && s.pending.kind !== 'over'; n++) {
        const p = s.pending;
        if (p.kind === 'branch') {
          for (const opt of p.options) {
            const pv = branchPreview(s, opt)!;
            expect(pv).not.toBeNull();
            const r = applyAction(s, { type: 'branch', tile: opt });
            const moved = r.events.find((e) => e.type === 'move' && e.unit === p.unit);
            if (pv.stop === 'fork') {
              expect(r.state.pending.kind).toBe('branch');
              expect(unitById(r.state, p.unit).tile).toBe(pv.tile);
            } else {
              expect(moved?.tile).toBe(pv.tile);
            }
            checked += 1;
          }
        }
        s = applyAction(s, botAction(s)).state;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('갈림길이 아니면 null', () => {
    const s = createGame(sampleConfig(1, 4)).state;
    expect(branchPreview(s, s.map.start)).toBeNull();
  });
});
