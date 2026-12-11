import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectChars } from '../scripts/lib/font-chars';
import { FONT_CHARS } from '../src/game/fontChars';

describe('글꼴 글자 목록', () => {
  it('화면 글에 쓰인 글자가 모두 미리 받을 목록에 있다 (빠지면 npm run font-chars)', () => {
    const missing = [...collectChars(resolve(__dirname, '../src'))].filter((c) => !FONT_CHARS.includes(c));
    expect(missing.join('')).toBe('');
  });
});
