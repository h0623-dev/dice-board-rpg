// 한글 찾기 [제안] (2026-12-27): 자판으로 친 글쇠 순서로 견줘서, 치는 도중에도 끊기지 않고 찾음.
// 예: 「라겐」을 치는 동안의 ㄹ → 라 → 락 → 라게 → 라겐이 모두 「라겐」에 맞음. 첫소리만(ㄹㄱ) 쳐도 됨.

const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
/** 자판이 두 글쇠를 묶어 만든 낱자 (첫소리 ㄱㅅ을 치면 ㄳ이 됨) */
const PAIRS: Record<string, string> = {
  ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
  ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ',
};

/** 띄어쓰기를 빼고 소문자로 */
function clean(s: string): string[] {
  return [...s.normalize('NFC').replace(/\s/g, '').toLowerCase()];
}

/** 글자 하나를 자판 글쇠 순서로 (한글이 아니면 그대로) */
function strokes(ch: string): string {
  const n = ch.charCodeAt(0) - 0xac00;
  if (n < 0 || n > 11171) return PAIRS[ch] ?? ch;
  return CHO[Math.floor(n / 588)] + JUNG[Math.floor((n % 588) / 28)] + JONG[n % 28];
}

function initial(ch: string): string {
  const n = ch.charCodeAt(0) - 0xac00;
  return n < 0 || n > 11171 ? ch : CHO[Math.floor(n / 588)];
}

/** 첫소리만 친 말인지 (ㄹㄱ) */
export function isInitials(query: string): boolean {
  return /^[ㄱ-ㅎ]+$/.test(clean(query).join(''));
}

/** 글 안에 찾는 말이 있는지. 찾는 말은 글자의 처음부터 맞아야 함 (빈 말은 늘 맞음) */
export function hangulMatch(text: string, query: string): boolean {
  const q = clean(query).map(strokes).join('');
  if (!q) return true;
  const chars = clean(text);
  if (isInitials(query)) return chars.map(initial).join('').includes(q);
  const parts = chars.map(strokes);
  return parts.some((_, i) => parts.slice(i).join('').startsWith(q));
}
