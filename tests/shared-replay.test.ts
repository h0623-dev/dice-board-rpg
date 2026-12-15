import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, packReplay, sampleConfig, type Action } from '../src/rules';
import { SHARED_MAX, SHARED_TTL, checkSharedReplay, parseSharedIndex, pruneShared } from '../src/net/shared-replay';
import { parseWatch, watchUrl, withoutInvite } from '../src/net/invite';

describe('판 다시보기 주소 공유', () => {
  const config = sampleConfig(5, 4);
  const done = { actions: [] as Action[] };
  let st = createGame(config).state;
  while (st.pending.kind !== 'over') {
    const a = botAction(st);
    done.actions.push(a);
    st = applyAction(st, a).state;
  }

  it('끝까지 간 판은 받고, 끝나지 않았거나 꾸민 판은 거절', () => {
    const rec = packReplay(config, done.actions, '2026-12-15T00:00:00Z');
    expect(typeof checkSharedReplay(rec)).toBe('object');
    expect(checkSharedReplay({ ...rec, actions: rec.actions.slice(0, 5) })).toBe('끝나지 않은 판입니다');
    expect(checkSharedReplay({ ...rec, actions: [{ type: '없는 행동' }, ...rec.actions] })).toBe('규칙에 맞지 않는 판 기록입니다');
    expect(checkSharedReplay({ ...rec, mapId: '없는 맵' })).toBe('판 기록 모양이 올바르지 않습니다');
    expect(checkSharedReplay('글')).toBe('판 기록 모양이 올바르지 않습니다');
  });

  it('7일 지난 것과 개수를 넘는 오래된 것은 지움', () => {
    const now = 10 * SHARED_TTL;
    const old = { id: 'aaaaaaaaaa', at: now - SHARED_TTL - 1 };
    const many = Array.from({ length: SHARED_MAX + 2 }, (_, i) => ({ id: `b${String(i).padStart(9, '0')}`, at: now - i }));
    const { keep, drop } = pruneShared([old, ...many], now);
    expect(keep).toHaveLength(SHARED_MAX);
    expect(drop).toContain('aaaaaaaaaa');
    expect(drop).toContain(`b${String(SHARED_MAX + 1).padStart(9, '0')}`);
    expect(parseSharedIndex([...keep, { id: 'X', at: 1 }])).toHaveLength(SHARED_MAX);
  });

  it('주소 만들기·읽기·지우기', () => {
    const url = watchUrl('https://example.com/game/?room=abcdef#x', 'abc123xyz0');
    expect(url).toBe('https://example.com/game/?watch=abc123xyz0');
    expect(parseWatch(new URL(url).search)).toBe('abc123xyz0');
    expect(parseWatch('?watch=../x')).toBeNull();
    expect(withoutInvite('?watch=abc123xyz0&dev=1')).toBe('?dev=1');
  });
});
