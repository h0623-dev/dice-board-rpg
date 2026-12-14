import { describe, expect, it } from 'vitest';
import {
  MAX_REPLAYS,
  addReplay,
  applyAction,
  botAction,
  createGame,
  emptyReplays,
  findReplay,
  packReplay,
  parseReplays,
  replayToEnd,
  sampleConfig,
  type Action,
} from '../src/rules';

/** 봇끼리 한 판 돌리며 행동을 기록 */
function playRecorded(seed: number) {
  const config = sampleConfig(seed, 4);
  let state = createGame(config).state;
  const actions: Action[] = [];
  while (state.pending.kind !== 'over' && state.turn.number <= 400) {
    const a = botAction(state);
    actions.push(a);
    state = applyAction(state, a).state;
  }
  return { config, actions, state };
}

describe('판 기록 다시보기', () => {
  it('처음 설정 + 행동 목록으로 같은 판이 똑같이 끝남 (저장 글을 거쳐도)', () => {
    for (const seed of [3, 17]) {
      const { config, actions, state } = playRecorded(seed);
      const rec = packReplay(config, actions, `t${seed}`);
      const back = parseReplays(JSON.stringify(addReplay(emptyReplays(), rec)));
      const again = replayToEnd(findReplay(back, `t${seed}`)!);
      expect(again.pending.kind).toBe(state.pending.kind);
      expect(again.turn.number).toBe(state.turn.number);
      expect(again.units.map((u) => [u.id, u.tile])).toEqual(state.units.map((u) => [u.id, u.tile]));
      expect(again.players.map((p) => p.hand)).toEqual(state.players.map((p) => p.hand));
    }
  });

  it('최근 판만 남기고, 빈 기록·깨진 글·없는 맵은 버림', () => {
    const { config, actions } = playRecorded(5);
    let save = emptyReplays();
    for (let i = 0; i < MAX_REPLAYS + 2; i++) save = addReplay(save, packReplay(config, actions, `a${i}`));
    expect(save.items.map((r) => r.at)).toEqual(['a6', 'a5', 'a4', 'a3', 'a2']);
    expect(addReplay(emptyReplays(), packReplay(config, [], 'x')).items).toHaveLength(0);
    expect(parseReplays('{깨짐').items).toHaveLength(0);
    const bad = { version: 1, items: [{ ...packReplay(config, actions, 'm'), mapId: '없는-맵' }] };
    expect(parseReplays(JSON.stringify(bad)).items).toHaveLength(0);
  });
});
