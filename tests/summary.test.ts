import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, gameSummary, sampleConfig, type Action } from '../src/rules';

function play(seed: number, players = 4) {
  const config = sampleConfig(seed, players);
  let state = createGame(config).state;
  const actions: Action[] = [];
  while (state.pending.kind !== 'over' && actions.length < 4000) {
    const a = botAction(state);
    actions.push(a);
    state = applyAction(state, a).state;
  }
  return { config, actions, state };
}

describe('판 요약', () => {
  it('플레이어마다 한 줄, 값은 0 이상이고 전투 승리 수가 전투 수를 넘지 않음', () => {
    for (const seed of [2, 5, 11]) {
      const { config, actions, state } = play(seed);
      const sum = gameSummary(config, actions);
      expect(sum).toHaveLength(state.players.length);
      for (const r of sum) {
        expect(r.battles).toBeGreaterThanOrEqual(state.players[r.player].battleWins);
        expect(r.steps).toBeGreaterThan(0);
        expect(r.cards).toBeGreaterThanOrEqual(0);
        if (r.battles > 0) expect(r.bestTotal).toBeGreaterThan(0);
      }
    }
  });

  it('여러 판을 돌리면 전투와 카드가 한 번 이상 나옴', () => {
    let battles = 0;
    let cards = 0;
    for (const seed of [1, 2, 3, 4]) {
      const { config, actions } = play(seed);
      for (const r of gameSummary(config, actions)) {
        battles += r.battles;
        cards += r.cards;
      }
    }
    expect(battles).toBeGreaterThan(0);
    expect(cards).toBeGreaterThan(0);
  });
});
