import { describe, expect, it } from 'vitest';
import { hasProfanity, maskProfanity } from '../src/net/profanity';

describe('욕설 거르기', () => {
  it('욕설 글자를 ＊로 가림', () => {
    expect(maskProfanity('아 씨발 졌다')).toBe('아 ＊＊ 졌다');
    expect(maskProfanity('병신같이')).toBe('＊＊같이');
    expect(maskProfanity('FUCK you')).toBe('＊＊＊＊ you');
  });

  it('사이에 띄어쓰기·숫자·기호를 넣어도 잡고, 그 기호는 남김', () => {
    expect(maskProfanity('씨 발')).toBe('＊ ＊');
    expect(maskProfanity('시1발')).toBe('＊1＊');
    expect(maskProfanity('ㅅ.ㅂ')).toBe('＊.＊');
  });

  it('욕이 아닌 말은 그대로', () => {
    for (const ok of ['시발점에서 출발', '시발역', '잘 부탁해요', '좋은 수!', '수고했어요', '새끼 고양이', '병원 신관']) {
      expect(maskProfanity(ok)).toBe(ok);
      expect(hasProfanity(ok)).toBe(false);
    }
  });
});
