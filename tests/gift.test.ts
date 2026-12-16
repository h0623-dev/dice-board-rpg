import { describe, expect, it } from 'vitest';
import { CHESSMEN, GIFT_WEEKLY, MAX_COPIES, emptySave, giftProblem, giftsLeft, parseSave, receiveGiftCard, receiveProblem, sendGiftCard } from '../src/rules';
import { GIFT_TTL, checkGift, parseGift } from '../src/net/gift';

describe('카드 선물', () => {
  const id = CHESSMEN[0].id;
  it('주 3번까지 보내고, 다음 주에 다시 셈. 보낸 카드는 빠짐', () => {
    let save = { ...emptySave(), cards: { [id]: MAX_COPIES } };
    for (let i = 0; i < GIFT_WEEKLY; i++) {
      expect(giftProblem(save, id, '2026-12-14')).toBeNull();
      save = sendGiftCard(save, id, '2026-12-14');
    }
    expect(save.cards[id]).toBeUndefined();
    save = { ...save, cards: { [id]: 1 } };
    expect(giftProblem(save, id, '2026-12-14')).toContain('한 주');
    expect(giftsLeft(save, '2026-12-21')).toBe(GIFT_WEEKLY);
    expect(giftProblem(save, id, '2026-12-21')).toBeNull();
    expect(giftProblem(save, CHESSMEN[1].id, '2026-12-21')).toContain('가지고 있지');
    // 저장했다 읽어도 남음
    expect(parseSave(JSON.stringify(save)).gifts).toEqual({ week: '2026-12-14', sent: 3 });
  });

  it('받기: 3장이면 못 받고, 아니면 1장 더함', () => {
    const save = { ...emptySave(), cards: { [id]: MAX_COPIES - 1 } };
    expect(receiveProblem(save, id)).toBeNull();
    const got = receiveGiftCard(save, id);
    expect(got.cards[id]).toBe(MAX_COPIES);
    expect(receiveProblem(got, id)).toContain('까지');
    expect(receiveProblem(save, 'nope')).toContain('알 수 없는');
  });

  it('서버 검사: 아는 카드만, 이름은 다듬고 7일이 지나면 없음', () => {
    expect(checkGift({ card: 'nope', from: 'a' }, 0)).toContain('알 수 없는');
    const g = checkGift({ card: id, from: '  보람  ' }, 1000);
    expect(g).toEqual({ card: id, from: '보람', at: 1000 });
    expect(checkGift({ card: id }, 0)).toMatchObject({ from: '이름 없는 소환사' });
    expect(parseGift(g, 1000 + GIFT_TTL - 1)).toEqual(g);
    expect(parseGift(g, 1000 + GIFT_TTL)).toBeNull();
  });
});
