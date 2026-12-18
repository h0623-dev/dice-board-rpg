import { describe, expect, it } from 'vitest';
import { TIPS, tipAt } from '../src/game/tips';

describe('처음 화면 도움말', () => {
  it('돌아가며 고름', () => {
    expect(tipAt(0)).toBe(TIPS[0]);
    expect(tipAt(TIPS.length)).toBe(TIPS[0]);
    expect(tipAt(-1)).toBe(TIPS[TIPS.length - 1]);
  });
  it('한국어만, 두 줄에 들어갈 길이', () => {
    for (const t of TIPS) {
      expect(t).not.toMatch(/[A-Za-z]/);
      expect(t.length).toBeLessThanOrEqual(50);
    }
  });
});

import { personalTips } from '../src/game/tips';
import { CHESSMEN, emptySave, forSale, nearestAchievement } from '../src/rules';

describe('내 기록 도움말', () => {
  it('다음 칭호·살 수 있는 찜 카드·싼 카드', () => {
    const wishId = CHESSMEN.find((c) => forSale(c) && c.tier === 'normal')!.id;
    const save = { ...emptySave(), games: 6, wins: 1, oil: 100000, wish: [wishId] };
    const tips = personalTips(save, [], '2026-12-14');
    expect(nearestAchievement(save, [])?.id).toBe('ten-marches');
    expect(tips[0]).toBe('다음 칭호 「열 번의 행군」까지 6/10 · 10판 하기');
    expect(tips[1]).toBe('찜한 카드 1장을 지금 살 수 있어요 · 불씨 보관소');
    expect(tips[2]).toMatch(/^이번 주 「▼ 쌈」 카드가 \d+장 있어요 · 불씨 보관소$/);
    for (const t of tips) expect(t).not.toMatch(/[A-Za-z]/);
  });
  it('처음 기록이면 처음 받은 카드로 「명부 수집가」가 가장 가까움, 등유가 없으면 찜 줄 없음', () => {
    const tips = personalTips({ ...emptySave(), oil: 0, wish: [CHESSMEN.find((c) => forSale(c))!.id] }, [], '2026-12-14');
    expect(tips[0]).toMatch(/^다음 칭호 「명부 수집가」까지 \d+\/40/);
    expect(tips.some((t) => t.startsWith('찜한 카드'))).toBe(false);
  });
});
