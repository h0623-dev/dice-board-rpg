import { describe, expect, it } from 'vitest';
import { BADGE_IDS, MAPS, achievements, badgeName, currentBadge, emptySave, parseSave, withBadge } from '../src/rules';

const maps = MAPS.map((m) => m.id);

describe('대표 칭호', () => {
  it('칭호 id 목록이 칭호 목록과 같고, 이름을 찾음', () => {
    expect(achievements(emptySave(), maps).map((a) => a.id)).toEqual([...BADGE_IDS]);
    expect(badgeName('first-light')).toBe('첫 등불');
    expect(badgeName('없는칭호')).toBe('');
    expect(badgeName(3)).toBe('');
  });

  it('이룬 칭호만 달 수 있고, 떼면 사라지고, 저장 글을 거쳐도 남음', () => {
    const none = emptySave();
    expect(withBadge(none, 'first-light', maps).badge).toBeUndefined();
    const won = { ...emptySave(), wins: 1, games: 1 };
    const worn = withBadge(won, 'first-light', maps);
    expect(worn.badge).toBe('first-light');
    expect(currentBadge(worn, maps)).toBe('첫 등불');
    expect(parseSave(JSON.stringify(worn)).badge).toBe('first-light');
    expect(withBadge(worn, null, maps).badge).toBeUndefined();
    // 모르는 id는 읽을 때 버림
    expect(parseSave(JSON.stringify({ ...worn, badge: '해킹' })).badge).toBeUndefined();
    // 조건이 사라진 칭호(기록이 잘린 「질풍」 등)는 보여 주지 않음
    expect(currentBadge({ ...emptySave(), badge: 'swift' }, maps)).toBe('');
  });
});
