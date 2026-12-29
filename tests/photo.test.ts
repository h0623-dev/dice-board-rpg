import { describe, expect, it } from 'vitest';
import { SEAT_NAMES, applyAction, botAction, createGame, playerDistance, sampleConfig } from '../src/rules';
import { photoInfo } from '../src/game/photo';

describe('판 사진 띠', () => {
  it('어느 장면이든 둔 차례대로 모두 적고, 남은 칸은 판과 같으며 한국어만', () => {
    let arrived = 0;
    for (const players of [2, 4, 6]) {
      const c = sampleConfig(players);
      let s = createGame({ ...c, players: SEAT_NAMES.slice(0, players).map((name, i) => ({ ...structuredClone(c.players[i % 4]), name })) }).state;
      expect(s.players).toHaveLength(players);
      for (let i = 0; i < 4000; i++) {
        const info = photoInfo(s, new Set([1]), new Date(2026, 11, 9));
        expect(info.where).toBe(`${s.map.name} · ${s.turn.number}턴`);
        expect(info.date).toBe('2026. 12. 9.');
        expect(info.players.map((p) => p.player)).toEqual(s.order);
        for (const p of info.players) {
          const d = playerDistance(s, p.player);
          expect(p.left).toBe(d === 0 ? '도착' : `${d}칸`);
          expect(p.mine).toBe(p.player === 1);
          if (d === 0) arrived++;
        }
        expect(info.where + info.players.map((p) => p.left).join('')).not.toMatch(/[A-Za-z]|undefined|NaN/);
        if (s.pending.kind === 'over') break;
        s = applyAction(s, botAction(s)).state;
      }
    }
    expect(arrived).toBeGreaterThan(0);
  });
});
