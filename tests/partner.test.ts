import { describe, expect, it } from 'vitest';
import { PARTNER_MIN_GAMES, PARTNER_TIERS, chronicleFace, emptySave, partnerOf } from '../src/rules';

const withStats = (chessmen: Record<string, { games: number; wins: number }>) => ({ ...emptySave(), chessmen });

describe('연대기 첫 쪽 그림 [제안 2026-12-31]', () => {
  it('처음 시작한 사람도, 판을 둔 사람도 있는 체스맨이 나옴', () => {
    const units = [{ members: [{ chessman: 'bram', slot: 'attack' as const }] }];
    expect(chronicleFace(emptySave(), units)).toBe('bram');
    expect(chronicleFace(emptySave(), [])).toBe('gren');
    expect(chronicleFace(withStats({ kay: { games: 1, wins: 0 } }), units)).toBe('kay');
    expect(chronicleFace(withStats({ 없는이: { games: 9, wins: 0 } }), units)).toBe('gren');
  });
});

describe('내 단짝 [제안 2026-12-19]', () => {
  it('3판 미만이면 단짝이 없음', () => {
    expect(partnerOf(emptySave())).toBeNull();
    expect(partnerOf(withStats({ ragen: { games: PARTNER_MIN_GAMES - 1, wins: 2 } }))).toBeNull();
  });

  it('가장 많이 낸 체스맨, 같으면 승률이 높은 쪽', () => {
    const p = partnerOf(withStats({ ragen: { games: 5, wins: 1 }, kay: { games: 5, wins: 4 }, aurel: { games: 3, wins: 3 } }));
    expect(p?.id).toBe('kay');
    expect(p?.stat).toEqual({ games: 5, wins: 4 });
  });

  it('단계: 3판 「함께 걷는 길」 → 10판 「믿음직한 전우」 → 30판 「평생의 단짝」', () => {
    const at = (games: number) => partnerOf(withStats({ ragen: { games, wins: 0 } }));
    expect(at(3)).toMatchObject({ tier: PARTNER_TIERS[0].name, next: { name: PARTNER_TIERS[1].name, left: 7 } });
    expect(at(9)?.next).toEqual({ name: PARTNER_TIERS[1].name, left: 1 });
    expect(at(10)).toMatchObject({ tier: PARTNER_TIERS[1].name, next: { name: PARTNER_TIERS[2].name, left: 20 } });
    expect(at(30)).toMatchObject({ tier: PARTNER_TIERS[2].name, next: null });
    expect(at(120)?.tier).toBe('평생의 단짝');
  });
});
