import { describe, expect, it } from 'vitest';
import { inviteUrl, parseInvite, withoutInvite } from '../src/net/invite';

describe('방 초대 주소', () => {
  it('만든 주소를 다시 읽으면 같은 방', () => {
    const url = inviteUrl('https://example.com/game/?x=1#top', { roomId: 'abc123def456', password: '비밀 1&2' });
    expect(url.startsWith('https://example.com/game/?room=abc123def456&pw=')).toBe(true);
    expect(parseInvite(new URL(url).search)).toEqual({ roomId: 'abc123def456', password: '비밀 1&2' });
  });

  it('비밀번호가 없으면 pw를 붙이지 않음', () => {
    expect(inviteUrl('https://example.com/', { roomId: 'abcdef', password: '' })).toBe('https://example.com/?room=abcdef');
  });

  it('모양이 틀린 방 번호는 무시', () => {
    expect(parseInvite('')).toBeNull();
    expect(parseInvite('?room=../lobby')).toBeNull();
    expect(parseInvite('?room=ABCDEF')).toBeNull();
    expect(parseInvite('?room=abc')).toBeNull();
  });

  it('초대를 지우고 다른 쿼리는 남김', () => {
    expect(withoutInvite('?room=abcdef&pw=1&dev=1')).toBe('?dev=1');
    expect(withoutInvite('?room=abcdef')).toBe('');
  });
});
