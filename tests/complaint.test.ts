import { describe, expect, it } from 'vitest';
import { COMPLAINT_KEEP, COMPLAINT_LIMIT, COMPLAINT_MAX, HUSH_TIME, HUSH_WINDOW, TalkWatch, blockedClient, pruneComplaints, type Complaint } from '../src/net/complaint';
import { LobbyCore } from '../src/net/lobby-core';
import type { LobbyOut } from '../src/net/protocol';

describe('신고 [제안 2026-12-31]', () => {
  it('서버가 기억한 말을 함께 적고, 한 사람은 10분에 한 번만', () => {
    const w = new TalkWatch('3번 방');
    w.seen('a', '가람');
    for (let i = 0; i < 9; i++) w.heard('b', '나루', `말 ${i}`, i);
    const c = w.complain('a', '나루', 0, 100) as Complaint;
    expect(c).toMatchObject({ where: '3번 방', target: '나루', client: 'b', reason: 0, at: 100 });
    expect(c.lines.map((l) => l.text)).toEqual(['말 3', '말 4', '말 5', '말 6', '말 7', '말 8']);
    expect(w.complain('a', '나루', 0, 200)).toBe('이미 신고했어요');
    expect(typeof w.complain('a', '나루', 0, 100 + HUSH_WINDOW)).toBe('object');
  });

  it('나, 없는 사람, 없는 까닭은 받지 않음', () => {
    const w = new TalkWatch('대기실');
    w.seen('a', '가람');
    w.seen('b', '나루');
    expect(w.complain('a', '가람', 0, 0)).toContain('나는');
    expect(w.complain('a', '다온', 0, 0)).toContain('찾지 못했어요');
    expect(w.complain('a', '나루', 99, 0)).toContain('까닭');
    expect(w.complain('a', '나루', '0', 0)).toContain('까닭');
    expect(w.complain('a', { name: '나루' }, 0, 0)).toContain('찾지 못했어요');
  });

  it('서로 다른 세 사람이 신고하면 10분 동안 말을 못 함', () => {
    const w = new TalkWatch('대기실');
    w.seen('x', '훼방');
    w.complain('a', '훼방', 0, 0);
    w.complain('b', '훼방', 1, 10);
    expect(w.hushed('x', 20)).toBe(0);
    w.complain('c', '훼방', 0, 20);
    expect(w.hushed('x', 20)).toBe(HUSH_TIME);
    expect(w.hushed('a', 20)).toBe(0);
    expect(w.hushed('x', 20 + HUSH_TIME)).toBe(0);
  });

  it('10분이 넘게 벌어진 신고는 합치지 않고, 한 사람이 마구 신고할 수 없음', () => {
    const w = new TalkWatch('대기실');
    w.seen('x', '훼방');
    w.complain('a', '훼방', 0, 0);
    w.complain('b', '훼방', 0, HUSH_WINDOW - 1);
    w.complain('c', '훼방', 0, HUSH_WINDOW + 1);
    expect(w.hushed('x', HUSH_WINDOW + 2)).toBe(0);
    for (let i = 0; i <= COMPLAINT_LIMIT; i++) w.seen(`p${i}`, `사람${i}`);
    for (let i = 0; i < COMPLAINT_LIMIT; i++) expect(typeof w.complain('z', `사람${i}`, 0, 5)).toBe('object');
    expect(w.complain('z', `사람${COMPLAINT_LIMIT}`, 0, 5)).toContain('잠시 뒤');
  });

  it('운영자가 막은 기기는 앞 6자 이상으로만 알아봄', () => {
    expect(blockedClient('abcdef123456', 'zzzzzz, abcdef')).toBe(true);
    expect(blockedClient('abcdef123456', 'abc,,')).toBe(false);
    expect(blockedClient('abcdef123456', undefined)).toBe(false);
  });

  it('30일이 지난 것과 깨진 것은 버리고, 너무 많으면 오래된 것부터', () => {
    const c = (at: number): Complaint => ({ at, where: '대기실', target: '가', client: 'c', reason: 0, lines: [] });
    expect(pruneComplaints([c(0), c(COMPLAINT_KEEP), { at: 1 }, null], COMPLAINT_KEEP + 5)).toHaveLength(1);
    expect(pruneComplaints(Array.from({ length: COMPLAINT_MAX + 7 }, (_, i) => c(i)), 10)[0].at).toBe(7);
    expect(pruneComplaints('x', 0)).toEqual([]);
  });

  it('대기실: 귓속말도 함께 전해지고, 신고한 사람에게만 답이 옴. 말을 못 하게 된 사람의 말은 나가지 않음', async () => {
    const out: [string, LobbyOut][] = [];
    const saved: Complaint[] = [];
    let now = 1000;
    const core = new LobbyCore({ send: (c, m) => out.push([c, m]), createRoom: async () => true, now: () => now, randomId: () => 'r', saveComplaint: (c) => saved.push(c) });
    ['a', 'b', 'c', 'x'].forEach((id, i) => core.join(id, ['가람', '나루', '다온', '훼방'][i]));
    await core.message('x', { t: 'chat', text: '나쁜 귓속말', to: '가람' });
    out.length = 0;
    await core.message('a', { t: 'complain', name: '훼방', reason: 0 });
    expect(saved[0].lines[0].text).toBe('나쁜 귓속말');
    expect(out).toEqual([['a', { t: 'complained', name: '훼방' }]]);
    await core.message('b', { t: 'complain', name: '훼방', reason: 0 });
    await core.message('c', { t: 'complain', name: '훼방', reason: 0 });
    now += 5000;
    out.length = 0;
    await core.message('x', { t: 'chat', text: '또 말하기' });
    expect(out).toHaveLength(1);
    expect(out[0][0]).toBe('x');
    expect(out[0][1]).toMatchObject({ t: 'error' });
  });
});
