import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** 기본으로 넣는 글자: 숫자·영문·자주 쓰는 기호 */
export const BASE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz +-−×÷=%:;.,!?()[]「」『』·…→←↑↓★☆♥♦♣♠/\'"~#&*@^_<>';

/** 한글 음절·자모 */
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힣]/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|json)$/.test(p) && !p.endsWith('fontChars.ts') ? [p] : [];
  });
}

/** src 폴더의 코드와 자료(문제 풀이 글)에 쓰인 한글 + 기본 글자 (정렬, 중복 없음) */
export function collectChars(srcDir: string): string {
  const set = new Set(BASE_CHARS);
  for (const f of files(srcDir)) for (const c of readFileSync(f, 'utf8').match(HANGUL) ?? []) set.add(c);
  return [...set].sort().join('');
}
