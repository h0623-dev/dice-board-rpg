import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, item, itemName, legalActions, replayConfig, winRate, type Action, type GameEvent, type GameState, type ReplayRecord } from '../src/rules';
import data from '../src/game/lesson.json';
import { LESSON_STEPS } from '../src/game/lessonSteps';

const record = data as unknown as ReplayRecord;

/** 정해 둔 수를 차례로 두며 내 차례마다 모음 */
function play(): { mine: { state: GameState; action: Action; events: GameEvent[] }[]; end: GameState } {
  let state = createGame(replayConfig(record)).state;
  const mine: { state: GameState; action: Action; events: GameEvent[] }[] = [];
  for (const action of record.actions) {
    // 규칙이 바뀌어 둘 수 없는 수가 되면 여기서 걸림 → npm run lesson 으로 판을 새로 고르고 단계 글도 고침
    expect(legalActions(state)).toContainEqual(action);
    const r = applyAction(state, action);
    if (state.pending.kind !== 'over' && state.pending.player === 0) mine.push({ state, action, events: r.events });
    state = r.state;
  }
  return { mine, end: state };
}

describe('배우기 판', () => {
  const { mine, end } = play();

  it('내가 두는 수와 단계 글의 차례가 같고, 배울 여섯 가지가 모두 있음', () => {
    expect(mine.map((m) => m.action.type)).toEqual(LESSON_STEPS.map((s) => s.type));
    expect(new Set(LESSON_STEPS.map((s) => s.type))).toEqual(new Set(['item', 'roll', 'attack', 'card', 'branch', 'ability']));
  });

  it('글에 적은 카드·칸·전투 결과가 판과 맞음', () => {
    const step = (i: number) => ({ ...mine[i], text: `${LESSON_STEPS[i].body} ${LESSON_STEPS[i].confirm ?? ''}` });
    const used = step(0);
    expect(used.action.type === 'item' && used.text.includes(`「${itemName(used.action.item)}」`)).toBe(true);
    expect(used.action.type === 'item' && item(used.action.item).summary).toContain('3턴 동안 이동 주사위 +1');
    // 굴린 뒤 마력샘에 멈춰 상대를 만남
    expect(step(1).events.some((e) => e.text.includes('마력샘'))).toBe(true);
    const card = step(3);
    expect(card.action.type === 'card' && card.action.item && card.text.includes(`「${itemName(card.action.item)}」`)).toBe(true);
    // 그 전투에서 7 이상 차이로 이겨 상대가 출발점으로
    expect(card.events.some((e) => e.text.includes('출발점으로'))).toBe(true);
    expect(step(4).state.players[0].battleWins).toBe(1);
    // 갈림길: 저주의 칸에 멈추고, 그때 손패는 한 장
    const fork = step(5);
    expect(fork.state.players[0].hand).toHaveLength(1);
    expect(fork.events.some((e) => e.text.includes('저주의 칸'))).toBe(true);
  });

  it('가르치는 수가 나쁜 수가 아니고, 다 배운 자리가 이기기 쉬운 자리임', () => {
    for (const { state, action } of mine) {
      const legal = legalActions(state);
      // 고를 것이 하나뿐이면 견줄 것이 없음
      if (legal.length < 2) continue;
      const rates = legal.map((a) => winRate(state, a, 0, 60, 5));
      const mineAt = legal.findIndex((a) => JSON.stringify(a) === JSON.stringify(action));
      expect(mineAt).toBeGreaterThanOrEqual(0);
      expect(Math.max(...rates) - rates[mineAt]).toBeLessThan(0.1);
    }
    expect(end.pending).toEqual({ kind: 'turn', player: 0 });
    expect(winRate(end, botAction(end), 0, 100, 9)).toBeGreaterThan(0.75);
    // 판을 수백 번 돌리므로 느린 컴퓨터에서도 넉넉하게
  }, 40000);
});
