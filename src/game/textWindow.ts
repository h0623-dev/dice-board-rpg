/**
 * 글자 입력 칸에 보일 구간 [start, end). 글이 칸보다 길면 커서(caret)가 늘 보이게 앞이나 뒤를 잘라 보임.
 * measure(s)는 s를 그렸을 때의 너비, start는 지난번 보이던 첫 글자 자리 (칸이 덜 흔들리게 이어 씀).
 * 화면 도구에 기대지 않는 계산이라 따로 시험함.
 */
export function visibleSpan(measure: (s: string) => number, shown: string, caret: number, start: number, width: number): { start: number; end: number } {
  const n = shown.length;
  const at = Math.max(0, Math.min(caret, n));
  if (measure(shown) <= width) return { start: 0, end: n };
  let s = Math.max(0, Math.min(start, at));
  while (s < at && measure(shown.slice(s, at)) > width) s++;
  let e = at;
  while (e < n && measure(shown.slice(s, e + 1)) <= width) e++;
  // 끝까지 보이는데 앞에 빈자리가 남으면 앞 글자를 더 보임 (글을 지울 때)
  if (e === n) while (s > 0 && measure(shown.slice(s - 1, e)) <= width) s--;
  // 이모지처럼 두 칸짜리 글자를 반으로 자르지 않음
  if (s > 0 && s < n && isLow(shown.charCodeAt(s))) s++;
  if (e < n && e > s && isLow(shown.charCodeAt(e))) e--;
  return { start: s, end: Math.max(s, e) };
}

function isLow(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}
