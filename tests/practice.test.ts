import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, gameResult, packReplay, practiceAt, practiceLead, practiceLine, practiceSeat, replayRanks, replayStateAt, replayToEnd, sampleConfig, type Action, type ReplayRecord } from '../src/rules';

function record(seed: number): ReplayRecord {
  const config = sampleConfig(seed, 4);
  let state = createGame(config).state;
  const actions: Action[] = [];
  while (state.pending.kind !== 'over') {
    const a = botAction(state);
    actions.push(a);
    state = applyAction(state, a).state;
  }
  return packReplay(config, actions, `t${seed}`);
}

const rec = record(3);

describe('다시보기에서 직접 해 보기', () => {
  it('어느 장면에서 시작해도 그때와 같은 수를 두면 그때와 똑같이 끝난다 (주사위까지)', () => {
    const end = replayToEnd(rec);
    for (const at of [0, 1, Math.floor(rec.actions.length / 3), Math.floor(rec.actions.length / 2), rec.actions.length - 1]) {
      let s = replayStateAt(rec, at);
      expect(s.pending.kind).not.toBe('over');
      for (const a of rec.actions.slice(at)) s = applyAction(s, a).state;
      expect(s).toEqual(end);
    }
  });

  it('범위를 넘는 자리는 처음과 마지막 수 앞으로 맞춘다', () => {
    expect(practiceAt(rec, -5)).toBe(0);
    expect(practiceAt(rec, NaN)).toBe(0);
    expect(practiceAt(rec, 1e9)).toBe(rec.actions.length - 1);
    expect(replayStateAt(rec, 1e9).pending.kind).not.toBe('over');
  });

  it('전투 도중 장면이면 그 전투 앞에서 시작해 기록대로 따라잡는다', () => {
    let battles = 0;
    for (let at = 0; at < rec.actions.length; at++) {
      const lead = practiceLead(rec, at);
      const here = replayStateAt(rec, at);
      expect(replayStateAt(rec, lead).pending.kind).not.toBe('battle-card');
      if (here.pending.kind !== 'battle-card') expect(lead).toBe(at);
      else {
        battles++;
        expect(lead).toBeLessThan(at);
        for (let i = lead + 1; i <= at; i++) expect(replayStateAt(rec, i).pending.kind).toBe('battle-card');
      }
    }
    expect(battles).toBeGreaterThan(0);
  });

  it('도중부터 봇이 이어 둬도 규칙대로 끝난다', () => {
    let s = replayStateAt(rec, Math.floor(rec.actions.length / 2));
    // 첫 수를 일부러 다르게: 할 수 있는 첫 수 대신 봇이 고른 수로 끝까지
    for (let i = 0; i < 4000 && s.pending.kind !== 'over'; i++) s = applyAction(s, botAction(s)).state;
    expect(s.pending.kind).toBe('over');
    expect(gameResult(s).map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  });

  it('그때 순위를 자리마다 알려 준다. 끝까지 안 간 기록·깨진 기록이면 빈 목록', () => {
    const ranks = replayRanks(rec);
    expect(new Map(gameResult(replayToEnd(rec)).map((r) => [r.player, r.rank]))).toEqual(ranks);
    expect(replayRanks({ ...rec, actions: rec.actions.slice(0, 5) }).size).toBe(0);
    expect(replayRanks({ ...rec, actions: [rec.actions[rec.actions.length - 1], ...rec.actions] }).size).toBe(0);
  });

  it('내 이름 자리를 먼저 고르고, 없으면 첫 자리', () => {
    expect(practiceSeat(rec, rec.players[2].name)).toBe(2);
    expect(practiceSeat(rec, '없는 이름')).toBe(0);
  });

  it('그때 순위와 견주는 글', () => {
    expect(practiceLine(3, 1)).toBe('그때 3위 → 이번 1위 ▲ 2계단 올랐어요');
    expect(practiceLine(1, 4)).toBe('그때 1위 → 이번 4위 ▼ 3계단 내려갔어요');
    expect(practiceLine(2, 2)).toBe('그때와 같은 2위예요');
    expect(practiceLine(undefined, 2)).toBe('이번에는 2위');
  });
});
