import { describe, expect, it } from 'vitest';
import { ROUND_LIMIT, addGame, applyAction, botAction, chronicleEntry, chronicleLine, createGame, emptySave, gameResult, humanWon, sampleConfig, type GameEvent, type GameState } from '../src/rules';

/** 봇으로 판이 끝날 때까지 (행동 상한) */
function play(s: GameState, max = 4000): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (let i = 0; i < max && s.pending.kind !== 'over'; i++) {
    const r = applyAction(s, botAction(s));
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

describe('바퀴 제한 몰수 [원작: 시간 내 골인이 없으면 전원 몰수]', () => {
  it('마지막 바퀴까지 아무도 도착하지 못하면 남은 거리로 순위, 등유 전원 몰수', () => {
    const s = createGame(sampleConfig(3, 4)).state;
    s.turn.round = ROUND_LIMIT; // 출발점에서 마지막 바퀴 시작 → 한 바퀴로는 도착 못 함
    const { state, events } = play(s);
    expect(state.pending.kind).toBe('over');
    expect(state.forfeit).toBe(true);
    expect(state.winner).toBeNull();
    const rows = gameResult(state);
    expect(rows.every((r) => r.gp === 0)).toBe(true);
    // 남은 거리 순
    for (let i = 1; i < rows.length; i++) expect(rows[i].distance).toBeGreaterThanOrEqual(rows[i - 1].distance);
    expect(events.some((e) => e.text.includes('몰수'))).toBe(true);
    // 연대기: 승리로 세지 않고 등유 0
    const e = chronicleEntry(state, [rows[0].player], 't');
    expect(e.forfeit).toBe(true);
    expect(humanWon(e)).toBe(false);
    expect(e.oil).toBe(0);
    expect(chronicleLine(e, [])).toContain('아무도');
    const save = addGame(emptySave(), e);
    expect(save.wins).toBe(0);
    expect(save.games).toBe(1);
  });

  it('남은 바퀴 10·5·1에서 진행 기록에 알림', () => {
    const s = createGame(sampleConfig(4, 2)).state;
    s.turn.round = ROUND_LIMIT - 12;
    const { events } = play(s);
    const warns = events.filter((e) => e.text.startsWith('⏳')).map((e) => e.text);
    // 그 전에 누가 도착했으면 알림이 덜 나올 수 있음
    expect(warns.length).toBeGreaterThan(0);
    expect(warns[0]).toContain('10바퀴 남았습니다');
  });

  it('보통 판은 몰수되지 않음', () => {
    const { state } = play(createGame(sampleConfig(5, 4)).state);
    expect(state.forfeit).toBeUndefined();
    expect(state.winner).not.toBeNull();
    expect(gameResult(state)[0].gp).toBeGreaterThan(0);
  });
});
