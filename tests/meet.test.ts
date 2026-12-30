import { describe, expect, it } from 'vitest';
import { MEET_HOUR, MEET_MAX, MEET_SLOTS, meetSlots, meetView, nextExpiry, parseMeets, pruneMeets, setPledge, type Pledge } from '../src/net/meet';
import { LobbyCore } from '../src/net/lobby-core';
import type { LobbyOut, MeetView } from '../src/net/protocol';
import { clockName, dueMeet, isNow, lobbyLine, mainMeet, meetInvite, meetName, parseMyMeets, syncMine, titleLine } from '../src/game/meet';

/** 이 기기 시각으로 그날 h시 m분 */
const at = (h: number, m = 0, day = 10) => new Date(2027, 0, day, h, m).getTime();
const NOW = at(20, 15);
const a = { client: 'aaaaaaaa', name: '아린' };
const b = { client: 'bbbbbbbb', name: '보람' };
const ok = (v: Pledge[] | string): Pledge[] => {
  if (typeof v === 'string') throw new Error(v);
  return v;
};

describe('모임 시간 (서버)', () => {
  it('지금이 든 시간부터 24칸, 정각만', () => {
    const s = meetSlots(NOW);
    expect(s.length).toBe(MEET_SLOTS);
    expect(s[0]).toBeLessThanOrEqual(NOW);
    expect(s[0] + MEET_HOUR).toBeGreaterThan(NOW);
    for (const bad of [s[0] + 1, s[0] - MEET_HOUR, s[23] + MEET_HOUR, '21', null, NaN]) expect(setPledge([], a, bad, true, NOW)).toBeTypeOf('string');
  });

  it('약속하고 거두기, 한 사람은 셋까지, 두 번 눌러도 하나', () => {
    const s = meetSlots(NOW);
    let list = ok(setPledge([], a, s[1], true, NOW));
    list = ok(setPledge(list, a, s[1], true, NOW));
    list = ok(setPledge(list, b, s[1], true, NOW));
    expect(list.length).toBe(2);
    expect(meetView(list, a.client, NOW)).toEqual([{ at: s[1], count: 2, names: ['아린', '보람'], mine: true }]);
    expect(meetView(list, 'zzzzzzzz', NOW)[0].mine).toBeUndefined();
    for (let i = 2; i <= MEET_MAX; i++) list = ok(setPledge(list, a, s[i], true, NOW));
    expect(setPledge(list, a, s[9], true, NOW)).toContain('3개까지');
    // 같은 시간을 다시 누르는 것은 막지 않음
    expect(setPledge(list, a, s[1], true, NOW)).not.toBeTypeOf('string');
    list = ok(setPledge(list, a, s[1], false, NOW));
    expect(meetView(list, a.client, NOW).map((m) => m.count)).toEqual([1, 1, 1]);
  });

  it('지난 약속과 이상한 저장값은 지움', () => {
    const s = meetSlots(NOW);
    const list = ok(setPledge([], a, s[0], true, NOW));
    expect(pruneMeets(list, s[0] + MEET_HOUR - 1).length).toBe(1);
    expect(pruneMeets(list, s[0] + MEET_HOUR)).toEqual([]);
    expect(parseMeets([...list, null, 3, { at: s[1] + 5, client: 'x', name: 'y' }, { at: s[1], client: 'x' }], NOW)).toEqual(list);
    expect(parseMeets('엉뚱', NOW)).toEqual([]);
    // 서버가 깨어나 지울 때 = 가장 이른 약속이 지나는 때
    expect(nextExpiry([])).toBeNull();
    const two = ok(setPledge(list, b, s[4], true, NOW));
    expect(nextExpiry(two)).toBe(s[0] + MEET_HOUR);
    expect(pruneMeets(two, nextExpiry(two)!).map((p) => p.client)).toEqual([b.client]);
    // 길어도 24시간 안에 지워짐
    expect(s[MEET_SLOTS - 1] + MEET_HOUR - NOW).toBeLessThanOrEqual(24 * MEET_HOUR);
  });

  it('대기실: 누르면 모두에게 가고 저장됨, 나가도 남음', async () => {
    const inbox = new Map<string, LobbyOut[]>();
    let saved: Pledge[] = [];
    let now = NOW;
    const core = new LobbyCore({ send: (c, m) => (inbox.get(c) ?? inbox.set(c, []).get(c)!).push(structuredClone(m)), createRoom: async () => true, now: () => now, randomId: () => 'x', saveMeets: (l) => (saved = l) });
    const last = <T extends LobbyOut['t']>(c: string, t: T) => [...(inbox.get(c) ?? [])].reverse().find((m) => m.t === t) as Extract<LobbyOut, { t: T }> | undefined;
    core.join('a', '아린');
    core.join('b', '보람');
    expect(last('a', 'welcome')!.meets).toEqual([]);
    const s = meetSlots(now);
    await core.message('a', { t: 'meet', at: s[2], on: true });
    expect(last('a', 'meets')!.meets).toEqual([{ at: s[2], count: 1, names: ['아린'], mine: true }]);
    expect(last('b', 'meets')!.meets).toEqual([{ at: s[2], count: 1, names: ['아린'] }]);
    expect(saved.length).toBe(1);
    await core.message('b', { t: 'meet', at: 5, on: true });
    expect(last('b', 'error')!.text).toContain('고를 수 없는');
    core.leave('a');
    now += MEET_HOUR;
    core.join('c', '세온');
    expect(last('c', 'welcome')!.meets).toEqual([{ at: s[2], count: 1, names: ['아린'] }]);
    now += 2 * MEET_HOUR;
    expect(core.meetsFor('c')).toEqual([]);
  });
});

describe('모임 시간 (화면)', () => {
  const m = (h: number, count: number, more: Partial<MeetView> = {}, day = 10): MeetView => ({ at: at(h, 0, day), count, names: ['아린'], ...more });

  it('시각 이름', () => {
    expect([0, 9, 12, 21].map((h) => clockName(h))).toEqual(['밤 12시', '오전 9시', '낮 12시', '오후 9시']);
    expect(clockName(21, 30)).toBe('오후 9시 30분');
    expect(meetName(at(21), NOW)).toBe('오후 9시');
    expect(meetName(at(0, 0, 11), NOW)).toBe('밤 12시');
    expect(meetName(at(9, 0, 11), NOW)).toBe('내일 오전 9시');
  });

  it('대기실 단추와 처음 화면의 글', () => {
    expect(lobbyLine([], NOW)).toContain('언제 올지');
    expect(lobbyLine([m(19, 5), m(21, 3), m(22, 1)], NOW)).toBe('모임 시간 · 오후 9시 3명 · 오후 10시 1명 ▸');
    expect(lobbyLine([m(20, 2), m(21, 3), m(22, 1), m(23, 1)], NOW)).toBe('모임 시간 · 지금 2명 · 오후 9시 3명 · 오후 10시 1명 … ▸');
    expect(titleLine([m(19, 5)], NOW)).toBeNull();
    expect(titleLine([m(21, 1), m(22, 4)], NOW)).toBe('오후 10시 4명 모임');
    expect(titleLine([m(21, 1, { mine: true }), m(22, 4)], NOW)).toBe('오후 9시 1명 모임');
    expect(titleLine([m(20, 2), m(22, 4)], NOW)).toBe('지금 2명 모이는 시간');
    expect(isNow(m(20, 1), NOW)).toBe(true);
    expect(mainMeet([m(22, 2), m(21, 2)], NOW)!.at).toBe(at(21));
  });

  it('친구에게 보내는 글', () => {
    expect(meetInvite(m(21, 3), NOW)).toBe('오늘 오후 9시에 「굴려라 기사단」에서 만나요! 벌써 3명이 모여요.');
    expect(meetInvite(m(9, 1, {}, 11), NOW)).toBe('내일 오전 9시에 「굴려라 기사단」에서 만나요!');
    expect(meetInvite(m(0, 1, {}, 11), NOW)).toBe('밤 12시에 「굴려라 기사단」에서 만나요!');
    expect(meetInvite(m(20, 1), NOW)).toContain('지금 「굴려라');
  });

  it('내 약속: 서버와 맞추고, 시작하고 30분 안에 한 번만 알림', () => {
    const mine = syncMine([{ at: at(21), told: true }], [m(21, 2, { mine: true }), m(22, 1, { mine: true }), m(23, 4)]);
    expect(mine).toEqual([{ at: at(21), told: true }, { at: at(22) }]);
    expect(dueMeet(mine, at(21, 5))).toBeNull();
    expect(dueMeet(mine, at(21, 59))).toBeNull();
    expect(dueMeet(mine, at(22, 0))).toEqual({ at: at(22) });
    expect(dueMeet(mine, at(22, 29))).toEqual({ at: at(22) });
    expect(dueMeet(mine, at(22, 31))).toBeNull();
    expect(parseMyMeets(JSON.stringify([...mine, { at: '엉뚱' }, null]), at(22, 30))).toEqual([{ at: at(22) }]);
    expect(parseMyMeets('{', NOW)).toEqual([]);
  });
});
