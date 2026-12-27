import { describe, expect, it } from 'vitest';
import { visibleSpan } from '../src/game/textWindow';

// 글자 하나 너비 10으로 셈
const m = (s: string) => s.length * 10;

describe('글자 입력 칸에 보일 구간', () => {
  it('칸에 다 들어가면 전부 보임', () => {
    expect(visibleSpan(m, 'abcde', 5, 0, 100)).toEqual({ start: 0, end: 5 });
    expect(visibleSpan(m, '', 0, 3, 100)).toEqual({ start: 0, end: 0 });
  });

  it('길면 끝에 쓰는 동안 뒤쪽이 보임', () => {
    const s = 'abcdefghijklmnop'; // 16글자, 칸에는 10글자
    expect(visibleSpan(m, s, 16, 0, 100)).toEqual({ start: 6, end: 16 });
  });

  it('커서를 앞으로 옮기면 앞쪽이 보임', () => {
    const s = 'abcdefghijklmnop';
    expect(visibleSpan(m, s, 2, 6, 100)).toEqual({ start: 2, end: 12 });
    // 커서가 이미 보이면 구간을 그대로 둠
    expect(visibleSpan(m, s, 9, 6, 100)).toEqual({ start: 6, end: 16 });
  });

  it('지워서 짧아지면 앞을 다시 채움', () => {
    expect(visibleSpan(m, 'abcdefghijkl', 12, 6, 100)).toEqual({ start: 2, end: 12 });
  });

  it('두 칸짜리 글자(이모지)를 반으로 자르지 않음', () => {
    const s = 'ab😀cdefghijk'; // 😀는 두 칸
    const span = visibleSpan(m, s, s.length, 0, 100);
    expect(s.charCodeAt(span.start) < 0xdc00 || s.charCodeAt(span.start) > 0xdfff).toBe(true);
    expect(span.end - span.start).toBeLessThanOrEqual(10);
  });
});
