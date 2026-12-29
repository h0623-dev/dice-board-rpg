import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, gameResult, packReplay, replayConfig, replayToEnd, sampleConfig, type Action, type GameState, type ReplayRecord } from '../src/rules';
import { compareDuel, duelInvite, duelRecord, duelReply, duelScore, scoreText, sentScore, type DuelScore } from '../src/game/challenge';
import { checkSharedReplay } from '../src/net/shared-replay';
import { duelUrl, parseDuel, parseWatch, watchUrl, withoutInvite } from '../src/net/invite';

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

/** 이름을 뺀 상태 */
const noNames = (s: GameState) => ({ ...s, players: s.players.map((p) => ({ ...p, name: '' })) });
const score = (rank: number, distance: number, turn: number, wins: number): DuelScore => ({ rank, distance, turn, wins });

describe('도전장', () => {
  it('이름만 바꾼 기록이라 같은 수를 두면 주사위까지 똑같고, 답장도 서버가 받아 줌', () => {
    for (const seed of [3, 11]) {
      const rec = record(seed);
      const mine = duelRecord(rec, 2, '친구');
      expect(mine.players[2].name).toBe('친구');
      expect(rec.players[2].name).not.toBe('친구');
      expect(mine.players[1]).toEqual(rec.players[1]);
      expect(noNames(replayToEnd(mine))).toEqual(noNames(replayToEnd(rec)));
      expect(createGame(replayConfig(mine)).state.players[2].name).toBe('친구');
      expect(typeof checkSharedReplay(mine)).toBe('object');
      expect(sentScore(mine, 2)).toEqual(sentScore(rec, 2));
    }
  });

  it('보낸 기록은 그 판의 결과 그대로, 못 읽는 기록이면 없음', () => {
    const rec = record(3);
    const end = replayToEnd(rec);
    for (const row of gameResult(end)) expect(sentScore(rec, row.player)).toEqual(score(row.rank, row.distance, end.turn.number, row.battleWins));
    expect(sentScore(rec, 7)).toBeNull();
    expect(sentScore({ ...rec, actions: rec.actions.slice(0, 5) }, 0)).toBeNull();
    expect(sentScore({ ...rec, actions: [...rec.actions, ...rec.actions] }, 0)).toBeNull();
    expect(duelScore(end, 9)).toBeNull();
  });

  it('순위 → 남은 칸 → 빠른 턴(1위끼리) → 전투 승 차례로 견줌', () => {
    const cmp = (a: DuelScore, b: DuelScore) => compareDuel(a, b, '아린');
    expect(cmp(score(2, 3, 20, 5), score(1, 0, 40, 0))).toEqual({ won: 1, line: '도전 성공! 아린 2위 · 나 1위' });
    expect(cmp(score(1, 0, 20, 0), score(3, 9, 20, 9))).toEqual({ won: -1, line: '아깝네요! 아린 1위 · 나 3위' });
    expect(cmp(score(2, 7, 20, 0), score(2, 4, 20, 0)).won).toBe(1);
    expect(cmp(score(1, 0, 20, 0), score(1, 0, 24, 9)).won).toBe(-1);
    // 1위가 아니면 턴 수는 남이 끝낸 때라 견주지 않음
    expect(cmp(score(2, 4, 20, 1), score(2, 4, 30, 2)).won).toBe(1);
    expect(cmp(score(1, 0, 20, 2), score(1, 0, 20, 2)).won).toBe(0);
    // 서로 바꾸면 결과도 뒤집힘
    const all = [1, 2].flatMap((r) => [0, 4].flatMap((d) => [20, 30].flatMap((t) => [0, 2].map((w) => score(r, d, t, w)))));
    for (const a of all) for (const b of all) expect(cmp(a, b).won + cmp(b, a).won).toBe(0);
  });

  it('보내는 글에 기록이 들어가고 영어가 섞이지 않음', () => {
    const [a, b] = [score(2, 3, 20, 1), score(1, 0, 18, 2)];
    expect(scoreText(a)).toBe('2위 · 남은 3칸 · 전투 1승');
    expect(scoreText(b)).toBe('1위 · 18턴 · 전투 2승');
    const texts = [duelInvite('국경 숲', 4, b), duelReply('국경 숲', a, b, { from: '아린', seat: 0, tries: 1 }), duelReply('국경 숲', b, a, { from: '아린', seat: 0, tries: 3 }), duelReply('국경 숲', a, a, { from: '아린', seat: 0, tries: 1 })];
    for (const t of texts) expect(t).not.toMatch(/[A-Za-z]|undefined/);
    expect(texts[1]).toContain('내가 이겼어요');
    expect(texts[2]).toContain('3번째 도전');
    expect(texts[3]).toContain('비겼어요');
  });

  it('주소는 다시보기 주소에 자리만 더함. 틀린 자리면 그냥 다시보기', () => {
    const url = duelUrl(watchUrl('https://example.com/game/?x=1', 'abcdefgh12'), 3);
    expect(url).toBe('https://example.com/game/?watch=abcdefgh12&duel=3');
    const search = new URL(url).search;
    expect([parseWatch(search), parseDuel(search)]).toEqual(['abcdefgh12', 3]);
    expect(withoutInvite(`${search}&x=1`)).toBe('?x=1');
    for (const bad of ['?watch=abcdefgh12', '?watch=abcdefgh12&duel=9', '?watch=abcdefgh12&duel=', '?watch=짧음&duel=1', '?duel=1']) expect(parseDuel(bad)).toBeNull();
  });
});
