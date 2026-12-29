import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MUTES_MAX, heard, loadMutes, talkers, toggleMute } from '../src/game/mutes';
import { QUICK_WORDS } from '../src/game/talkPanel';
import { CHAT_MAX, cleanChat, type ChatLine } from '../src/net/protocol';

vi.mock('phaser', () => ({ GameObjects: {}, Scene: class {} }));
vi.mock('../src/game/theme', () => ({}));

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
const line = (from: string, text: string, more: Partial<ChatLine> = {}): ChatLine => ({ from, text, at: 0, ...more });

describe('말 가리기', () => {
  beforeEach(() => kept.clear());

  it('누를 때마다 가림·풀림, 망가진 저장 글은 빈 목록', () => {
    expect(toggleMute('보람')).toBe(true);
    expect(toggleMute('세온')).toBe(true);
    expect(loadMutes()).toEqual(['세온', '보람']);
    expect(toggleMute('보람')).toBe(false);
    expect(loadMutes()).toEqual(['세온']);
    kept.set('dbr-mutes', '{');
    expect(loadMutes()).toEqual([]);
    kept.set('dbr-mutes', '[1, "", "도윤"]');
    expect(loadMutes()).toEqual(['도윤']);
    for (let i = 0; i < MUTES_MAX + 5; i++) toggleMute(`손님${i}`);
    expect(loadMutes()).toHaveLength(MUTES_MAX);
  });

  it('가린 사람의 말과 귓속말만 숨기고, 알림 글과 내 말은 늘 보임', () => {
    const muted = ['보람', '아린'];
    expect(heard(line('보람', '야'), '아린', muted)).toBe(false);
    expect(heard(line('보람', '야', { to: '아린' }), '아린', muted)).toBe(false);
    expect(heard(line('보람', '보람 님이 들어왔습니다', { system: true }), '아린', muted)).toBe(true);
    expect(heard(line('아린', '안녕'), '아린', muted)).toBe(true);
    expect(heard(line('세온', '안녕'), '아린', muted)).toBe(true);
  });

  it('최근에 말한 사람부터, 나는 빼고, 이미 가린 사람은 끝에라도 나옴', () => {
    const lines = [line('보람', '1'), line('', '알림', { system: true }), line('세온', '2'), line('아린', '3'), line('보람', '4')];
    expect(talkers(lines, ['아린', '도윤', '세온'], '아린', ['미루', '보람'])).toEqual(['보람', '세온', '도윤', '미루']);
    expect(talkers([], ['아린'], '아린', [])).toEqual([]);
  });

  it('빠른 말은 서버의 말 다듬기를 그대로 통과함', () => {
    for (const q of QUICK_WORDS) expect(cleanChat(q, CHAT_MAX)).toBe(q);
    expect(new Set(QUICK_WORDS).size).toBe(QUICK_WORDS.length);
    expect(QUICK_WORDS.length % 2).toBe(0);
  });
});
