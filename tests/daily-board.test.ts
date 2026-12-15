import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, dailyConfig, easyBotAction, legalActions, type Action } from '../src/rules';
import { addEntry, boardView, clientAt, dayAccepted, parseBoard, replayKey, verifyDaily, type BoardEntry } from '../src/net/daily-board';

const DAY = '2026-12-15';

/** 오늘의 판을 끝까지: 사람(0번)은 pick으로, 봇은 봇대로 */
function play(pick: (s: ReturnType<typeof createGame>['state']) => Action): Action[] {
  const { config } = dailyConfig(DAY, '가람');
  let s = createGame(config).state;
  const actions: Action[] = [];
  while (s.pending.kind !== 'over') {
    const a = s.pending.player === 0 ? pick(s) : botAction(s);
    actions.push(a);
    s = applyAction(s, a).state;
  }
  return actions;
}

describe('오늘의 도전 순위표', () => {
  const actions = play(botAction);

  it('제대로 둔 판은 순위와 턴을 돌려줌', () => {
    const r = verifyDaily(DAY, '가람', actions);
    expect(typeof r).toBe('object');
    if (typeof r === 'object') {
      expect(r.rank).toBeGreaterThanOrEqual(1);
      expect(r.rank).toBeLessThanOrEqual(4);
      expect(r.turns).toBeGreaterThan(0);
    }
  });

  it('사람 차례는 봇과 달라도 규칙에 맞으면 받음', () => {
    const other = play((s) => easyBotAction(s));
    expect(typeof verifyDaily(DAY, '가람', other)).toBe('object');
  });

  it('끝나지 않은 판, 꾸민 봇 차례, 다른 날짜의 판은 거절', () => {
    expect(verifyDaily(DAY, '가람', actions.slice(0, -1))).toBe('끝나지 않은 판입니다');
    expect(verifyDaily(DAY, '가람', [])).toBe('판 기록이 올바르지 않습니다');
    expect(verifyDaily('2026-12-16', '가람', actions)).toBeTypeOf('string');
    // 봇 차례 행동을 다른 합법 행동으로 바꿔 봄
    const { config } = dailyConfig(DAY, '가람');
    let s = createGame(config).state;
    for (let i = 0; i < actions.length; i++) {
      const p = s.pending;
      if (p.kind !== 'over' && p.player !== 0) {
        const alt = legalActions(s).find((a) => JSON.stringify(a) !== JSON.stringify(actions[i]));
        if (alt) {
          const forged = [...actions.slice(0, i), alt, ...actions.slice(i + 1)];
          expect(verifyDaily(DAY, '가람', forged)).toBe('봇 차례 기록이 맞지 않습니다');
          return;
        }
      }
      s = applyAction(s, actions[i]).state;
    }
    throw new Error('바꿔 볼 봇 차례가 없음');
  });

  it('기기마다 가장 좋은 기록 하나, 좋은 순', () => {
    let b: BoardEntry[] = [];
    b = addEntry(b, { name: '가람', client: 'a', rank: 3, turns: 20, at: 1 });
    b = addEntry(b, { name: '나래', client: 'b', rank: 1, turns: 25, at: 2 });
    b = addEntry(b, { name: '다온', client: 'c', rank: 1, turns: 18, at: 3 });
    b = addEntry(b, { name: '가람2', client: 'a', rank: 4, turns: 10, at: 4 }); // 더 나쁨 → 이름만 바뀜
    expect(b.map((x) => `${x.client}${x.rank}-${x.turns}`)).toEqual(['c1-18', 'b1-25', 'a3-20']);
    expect(b[2].name).toBe('가람2');
    b = addEntry(b, { name: '가람', client: 'a', rank: 1, turns: 18, at: 5 }); // 같은 기록이면 먼저 낸 사람이 위
    expect(b.map((x) => x.client)).toEqual(['c', 'a', 'b']);
    const v = boardView(DAY, b, 'a');
    expect(v.mine).toMatchObject({ place: 2, you: true });
    expect(v.total).toBe(3);
    expect(parseBoard([...b, { name: 1 }])).toHaveLength(3);
  });

  it('서버 날짜 앞뒤 하루까지만', () => {
    const now = Date.parse('2026-12-15T10:00:00Z');
    expect(dayAccepted('2026-12-14', now)).toBe(true);
    expect(dayAccepted('2026-12-16', now)).toBe(true);
    expect(dayAccepted('2026-12-17', now)).toBe(false);
    expect(dayAccepted('어제', now)).toBe(false);
  });

  it('순위 자리로 기기 찾기 (다시보기)', () => {
    const b: BoardEntry[] = [{ name: '가', client: 'a', rank: 1, turns: 9, at: 1 }, { name: '나', client: 'b', rank: 2, turns: 9, at: 2 }];
    expect(clientAt(b, 2)).toBe('b');
    expect(clientAt(b, 0)).toBeNull();
    expect(clientAt(b, 3)).toBeNull();
    expect(clientAt(b, 1.5)).toBeNull();
    expect(replayKey(DAY, 'a')).toBe('dailyrec:2026-12-15:a');
  });
});
