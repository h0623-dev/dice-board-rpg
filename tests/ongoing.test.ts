import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, packReplay, parseOngoing, resumeState, sampleConfig, type Action, type OngoingGame } from '../src/rules';

function halfway(seed: number, steps: number) {
  const config = sampleConfig(seed, 3);
  let state = createGame(config).state;
  const actions: Action[] = [];
  while (state.pending.kind !== 'over' && actions.length < steps) {
    const a = botAction(state);
    actions.push(a);
    state = applyAction(state, a).state;
  }
  const g: OngoingGame = { version: 1, record: packReplay(config, actions, 'now'), humans: [0], turnTime: 30, botLevel: 'easy', lobby: true };
  return { g, state };
}

describe('하다 만 판 이어 하기', () => {
  it('저장 글을 거쳐 다시 돌리면 그 자리 상태와 똑같음', () => {
    const { g, state } = halfway(4, 40);
    const back = parseOngoing(JSON.stringify(g));
    expect(back).not.toBeNull();
    expect(back!.humans).toEqual([0]);
    expect(back!.turnTime).toBe(30);
    expect(back!.botLevel).toBe('easy');
    expect(back!.lobby).toBe(true);
    expect(resumeState(back!)).toEqual(state);
  });

  it('연전 중인 판은 지난 판 순위도 이어 받음', () => {
    const { g } = halfway(4, 10);
    const series = { total: 3, ranks: [[2, 1, 3]] };
    expect(parseOngoing(JSON.stringify({ ...g, series }))!.series).toEqual(series);
    expect(parseOngoing(JSON.stringify({ ...g, series: { total: 9, ranks: [] } }))!.series).toBeUndefined();
  });

  it('진행 시간(등유 지급 조건)도 이어 받음, 이상한 값은 버림', () => {
    const { g } = halfway(4, 10);
    expect(parseOngoing(JSON.stringify({ ...g, playedMs: 95_000 }))!.playedMs).toBe(95_000);
    expect(parseOngoing(JSON.stringify({ ...g, playedMs: -5 }))!.playedMs).toBeUndefined();
    expect(parseOngoing(JSON.stringify(g))!.playedMs).toBeUndefined();
  });

  it('깨진 글·행동 없음·모르는 맵은 null', () => {
    expect(parseOngoing(null)).toBeNull();
    expect(parseOngoing('{')).toBeNull();
    const { g } = halfway(4, 10);
    expect(parseOngoing(JSON.stringify({ ...g, record: { ...g.record, actions: [] } }))).toBeNull();
    expect(parseOngoing(JSON.stringify({ ...g, record: { ...g.record, mapId: 'nope' } }))).toBeNull();
    expect(parseOngoing(JSON.stringify({ ...g, humans: [] }))).toBeNull();
  });

  it('규칙에 안 맞는 행동이 섞인 기록은 이어 하지 않음', () => {
    const { g } = halfway(4, 10);
    const bad = { ...g, record: { ...g.record, actions: [...g.record.actions, { type: 'branch', tile: 'nowhere' } as Action] } };
    expect(resumeState(bad)).toBeNull();
  });
});
