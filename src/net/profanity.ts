// 채팅·이름 욕설 거르기 [제안] (2026-12-15, 원작 대기실의 욕설 필터를 본뜸. 낱말 목록은 새로 정함).
// 서버가 걸러 모두에게 같은 글이 보이게 함. 글자 사이에 띄어쓰기·숫자·기호를 끼워 넣어도 잡음.
// 잡은 글자는 ＊로 바꿈 (띄어쓰기·기호는 그대로).

/** 거르는 낱말 (소문자). 뒤의 not은 이 말이 바로 뒤에 오면 욕이 아님 (예: 시발점) */
const WORDS: { w: string; not?: string[] }[] = [
  { w: '씨발' },
  { w: '시발', not: ['점', '역', '택'] },
  { w: '씨바' },
  { w: '씨팔' },
  { w: '시팔' },
  { w: 'ㅅㅂ' },
  { w: 'ㅆㅂ' },
  { w: 'ㅅ1ㅂ' },
  { w: '병신' },
  { w: 'ㅂㅅ' },
  { w: '븅신' },
  { w: '개새끼' },
  { w: '개새기' },
  { w: '개색기' },
  { w: '개색끼' },
  { w: '개쉐이' },
  { w: '좆' },
  { w: 'ㅈ같' },
  { w: '존나' },
  { w: 'ㅈㄴ' },
  { w: '졸라' },
  { w: '지랄' },
  { w: 'ㅈㄹ' },
  { w: '미친놈' },
  { w: '미친년' },
  { w: '썅' },
  { w: '니미' },
  { w: '느금마' },
  { w: '니애미' },
  { w: '애미' },
  { w: '애비' },
  { w: '엠창' },
  { w: '염병' },
  { w: '닥쳐' },
  { w: 'fuck' },
  { w: 'shit' },
  { w: 'bitch' },
];

/** 낱말 글자 사이에 끼워 넣어도 잡는 것: 띄어쓰기·숫자·기호 (한 곳에 3자까지) */
const GAP = '[\\s\\d_.,!?~*^\\-+=/\\\\|:;\'"`@#$%&()\\[\\]{}<>·…ㆍ]{0,3}';

function escape(c: string): string {
  return c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PATTERNS = WORDS.map(({ w, not }) => {
  const body = [...w].map(escape).join(GAP);
  const tail = not?.length ? `(?!${GAP}(?:${not.map(escape).join('|')}))` : '';
  return new RegExp(body + tail, 'gi');
});

/** 욕설 글자를 ＊로 가림. 바뀐 것이 없으면 그대로 */
export function maskProfanity(text: string): string {
  let out = text;
  for (const re of PATTERNS) {
    re.lastIndex = 0;
    out = out.replace(re, (m) => m.replace(/[^\s\d_.,!?~*^\-+=/\\|:;'"`@#$%&()[\]{}<>·…ㆍ]/g, '＊'));
  }
  return out;
}

/** 욕설이 들어 있나 */
export function hasProfanity(text: string): boolean {
  return maskProfanity(text) !== text;
}
