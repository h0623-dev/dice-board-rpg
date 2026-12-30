import { describe, expect, it } from 'vitest';
import { RoomCore } from '../src/net/room-core';
import type { RoomOut } from '../src/net/protocol';
import { CARD_WORDS, CHESSMEN, FEAT_TOTAL, STORY_MAPS, achievements, cardRate, emptySave, nameCardCode, nameCardOf, parseSave, readNameCard, withCardHidden, withOrder, withWords, type ChronicleSave } from '../src/rules';

const maps = STORY_MAPS.map((m) => m.id);
const [a, b] = CHESSMEN;
const save: ChronicleSave = { ...withOrder(emptySave(), 2), name: '아린', games: 12, wins: 5, chessmen: { [a.id]: { games: 4, wins: 2 }, [b.id]: { games: 9, wins: 3 } } };

describe('소환사 명함', () => {
  it('기록에서 명함을 만들고, 글로 바꿨다 읽어도 같음', () => {
    const c = nameCardOf(save, maps);
    expect(c).toMatchObject({ games: 12, wins: 5, order: 2, die: 'ivory', mate: { id: b.id, games: 9 }, habit: null, words: 0 });
    expect(c.feats).toBe(achievements(save, maps).filter((x) => x.now >= x.goal).length);
    expect(cardRate(c)).toBe(42);
    expect(readNameCard(nameCardCode(c))).toEqual(c);
    const none = nameCardOf(emptySave(), maps);
    expect([none.mate, none.order, cardRate(none)]).toEqual([null, null, null]);
    expect(readNameCard(nameCardCode(none))).toEqual(none);
    const full = { ...c, habit: 'trapper' as const, words: CARD_WORDS.length - 1, die: 'gold' };
    expect(readNameCard(nameCardCode(full))).toEqual(full);
  });

  it('남이 보낸 틀린 글은 받지 않음', () => {
    const c = nameCardOf(save, maps);
    const bad = [
      '', '엉뚱한 글', null, 7, 'x'.repeat(200),
      nameCardCode({ ...c, wins: 13 }),
      nameCardCode({ ...c, games: 100_000 }),
      nameCardCode({ ...c, feats: FEAT_TOTAL + 1 }),
      nameCardCode({ ...c, order: 4 }),
      nameCardCode({ ...c, die: 'glass' }),
      nameCardCode({ ...c, mate: { id: 'nobody', games: 3 } }),
      nameCardCode({ ...c, habit: 'sleepy' as never }),
      nameCardCode({ ...c, words: CARD_WORDS.length }),
      nameCardCode(c).replace('1.12.', '1.012.'),
      `${nameCardCode(c)}.0`,
      nameCardCode(c).replace(/^1/, '2'),
    ];
    for (const x of bad) expect(readNameCard(x), String(x)).toBeNull();
  });

  it('한마디와 숨기기는 저장에 남고, 처음 것으로 돌아오면 지워짐', () => {
    const s = withCardHidden(withWords(save, 3), true);
    const back = parseSave(JSON.stringify(s));
    expect([back.words, back.cardHidden]).toEqual([3, true]);
    const off = withCardHidden(withWords(back, 0), false);
    expect('words' in off || 'cardHidden' in off).toBe(false);
    expect(withWords(save, 99).words).toBeUndefined();
    // 더 새로운 버전에서 고른 모르는 번호는 처음 것으로
    expect(nameCardOf(parseSave(JSON.stringify({ ...save, words: 60 })), maps).words).toBe(0);
    for (const w of CARD_WORDS) {
      expect([...w].length).toBeLessThanOrEqual(14);
      expect(w).not.toMatch(/[A-Za-z]/);
    }
  });

  it('온라인 방: 바른 명함만 모두에게 보이고, 다시 들어오면 새 명함', () => {
    const out = new Map<string, RoomOut[]>();
    const room = new RoomCore('r', 1, '방', '', { send: (c, m) => void (out.get(c) ?? out.set(c, []).get(c)!).push(structuredClone(m)), report: () => undefined, now: () => 1000, setTimer: () => undefined, random: () => 0.3 });
    const code = nameCardCode(nameCardOf(save, maps));
    room.join('a', '아린', '', '', code);
    room.join('b', '보람', '', '', '1.5.9.0.-.ivory.-.0.-.0');
    room.join('c', '세온', '');
    const seats = () => [...out.get('c')!].reverse().find((m) => m.t === 'room')!.room.seats;
    expect(seats().map((s) => s.card)).toEqual([code, undefined, undefined, undefined, undefined, undefined]);
    room.leave('a', false);
    const next = nameCardCode(nameCardOf(withWords(save, 5), maps));
    room.join('a', '아린', '', '', next);
    expect(seats()[0].card).toBe(next);
  });
});
