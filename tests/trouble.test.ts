import { describe, expect, it } from 'vitest';
import { isOurs, parseTroubles, troubleOf, troubleText } from '../src/game/trouble';

const HOME = 'https://example.com';
const err = (msg: string, stack = `Error: ${msg}\n    at go (${HOME}/game/assets/index-abc.js:10:22)\n    at run (${HOME}/game/assets/index-abc.js:1:2)`, E = Error) => Object.assign(new E(msg), { stack });

describe('뜻밖의 오류 [제안 2026-12-31]', () => {
  it('우리 코드에서 난 것만, 인터넷·브라우저가 막은 것은 뺌', () => {
    expect(isOurs(err('없는 체스맨: x'), HOME)).toBe(true);
    expect(isOurs(err("Cannot read properties of undefined (reading 'x')", undefined, TypeError), HOME)).toBe(true);
    expect(isOurs(err('Failed to fetch', undefined, TypeError), HOME)).toBe(false);
    expect(isOurs(err('play() failed because the user gesture is missing'), HOME)).toBe(false);
    expect(isOurs(err('무엇', 'Error: 무엇\n    at https://accounts.google.com/gsi/client:1:1'), HOME)).toBe(false);
    expect(isOurs('글자', HOME)).toBe(false);
  });

  it('보낼 글에는 주소 없이 파일 이름과 자리만', () => {
    const t = troubleOf(err('없는 체스맨: x'), 'field', new Date('2026-12-31T05:06:07Z'));
    expect(t).toMatchObject({ at: '2026-12-31T05:06', scene: 'field', what: 'Error: 없는 체스맨: x' });
    expect(troubleText(t)).toContain('index-abc.js:10:22');
    expect(troubleText(t)).not.toContain('example.com');
  });

  it('적어 둔 것이 깨졌으면 버림', () => {
    const t = troubleOf(err('가'), 'title', new Date(0));
    expect(parseTroubles(JSON.stringify([t, { at: 1 }, t, t, t]))).toHaveLength(3);
    expect(parseTroubles('{')).toEqual([]);
    expect(parseTroubles(null)).toEqual([]);
  });
});
