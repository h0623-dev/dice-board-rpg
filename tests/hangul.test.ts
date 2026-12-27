import { describe, expect, it } from 'vitest';
import { CHESSMEN } from '../src/rules';
import { findCards } from '../src/game/cardFilter';
import { hangulMatch, isInitials } from '../src/game/hangul';

const names = (q: string) => findCards(CHESSMEN, q, () => '').map((f) => f.c.name);

describe('한글 찾기', () => {
  it('치는 도중의 모든 단계에서 찾는 이름이 사라지지 않음', () => {
    for (const q of ['ㄹ', '라', '락', '라게', '라겐']) expect(names(q), q).toContain('검은 결투가 라겐');
    // 겹받침·겹홀소리를 거치는 글자
    for (const q of ['가', '갑', '값', '갑사', '갑사ㄱ', '갑사과']) expect(hangulMatch('갑사과', q), q).toBe(true);
    for (const q of ['성', '성고', '성과']) expect(hangulMatch('성과', q), q).toBe(true);
  });

  it('첫소리로 찾고, 자판이 묶은 낱자(ㄳ)도 풀어서 봄', () => {
    expect(names('ㄹㄱ')).toContain('검은 결투가 라겐');
    expect(names('ㅇㄱㄲ')).toEqual(['야경꾼 창병']);
    expect(hangulMatch('묘지기 검사 그렌', 'ㄱㄳ')).toBe(true);
    expect(isInitials('ㄱㅅ')).toBe(true);
    expect(isInitials('라ㄱ')).toBe(false);
    expect(isInitials('')).toBe(false);
  });

  it('띄어쓰기는 상관없고, 글자 가운데부터는 맞지 않음', () => {
    expect(names('결투가라겐')).toEqual(['검은 결투가 라겐']);
    expect(names(' 라 겐 ')).toEqual(['검은 결투가 라겐']);
    // 「각」의 받침 ㄱ + 「아」는 「가」가 아님
    expect(hangulMatch('각아', '가아')).toBe(false);
    expect(hangulMatch('라겐', '에')).toBe(false);
    expect(names('없는이름')).toEqual([]);
  });

  it('모든 체스맨을 자기 이름으로 찾을 수 있고, 빈 말이면 모두 그대로', () => {
    for (const c of CHESSMEN) expect(names(c.name)).toContain(c.name);
    expect(findCards(CHESSMEN, '', () => '').map((f) => f.c)).toEqual([...CHESSMEN]);
  });

  it('이름에 맞는 카드가 먼저, 어빌리티로 찾은 카드는 뒤. 첫소리는 이름만', () => {
    const list = CHESSMEN.slice(0, 4);
    const ab = (c: { id: string }) => (c.id === list[0].id ? '창병의 돌진' : c.id === list[3].id ? '문지기' : '이동 D');
    expect(findCards(list, '문지기', ab).map((f) => [f.c.name, f.by])).toEqual([['문지기 방패병', 'name'], ['굴뚝 꼬마', 'ability']]);
    expect(findCards(list, '이동 d', ab).map((f) => f.by)).toEqual(['ability', 'ability']);
    expect(findCards(list, 'ㅊㅂㅇ', ab)).toEqual([]);
  });
});
