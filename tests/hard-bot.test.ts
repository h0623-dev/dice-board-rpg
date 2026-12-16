import { describe, expect, it } from 'vitest';
import { botActionFor, hardBotAction, legalActions, sampleConfig, simulate, applyAction, currentPlayer, BOT_LEVELS, BOT_LEVEL_NAMES } from '../src/rules';

describe('어려운 봇', () => {
  it('늘 규칙 안의 수를 두고, 같은 상태면 같은 수', () => {
    let s = simulate(sampleConfig(3, 3), botActionFor('normal'), 4).state;
    for (let i = 0; i < 25 && s.pending.kind !== 'over'; i++) {
      const p = s.pending;
      const who = 'player' in p ? p.player : currentPlayer(s);
      const a = who === 0 ? hardBotAction(s) : botActionFor('normal')(s);
      if (who === 0) {
        expect(legalActions(s).map((x) => JSON.stringify(x))).toContain(JSON.stringify(a));
        expect(hardBotAction(s)).toEqual(a);
      }
      s = applyAction(s, a).state;
    }
  }, 60000);
  it('실력 이름', () => {
    expect(BOT_LEVELS).toContain('hard');
    expect(BOT_LEVEL_NAMES.hard).toBe('어려움');
    expect(botActionFor('hard')).toBe(hardBotAction);
  });
});
