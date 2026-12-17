import { describe, expect, it } from 'vitest';
import { addDaily, dailyCompare } from '../src/rules/daily';

describe('오늘의 도전 어제와 비교', () => {
  it('어제·오늘 모두 했을 때만', () => {
    let r = addDaily(null, '2026-12-16', 3, 30);
    expect(dailyCompare(r, '2026-12-16')).toBeNull();
    r = addDaily(r, '2026-12-17', 2, 28);
    expect(dailyCompare(r, '2026-12-17')).toBe('어제 3위 → 오늘 최고 2위 ▲');
    r = addDaily(r, '2026-12-17', 1, 25);
    expect(dailyCompare(r, '2026-12-17')).toBe('어제 3위 → 오늘 최고 1위 ▲');
    const w = addDaily(addDaily(null, '2026-12-16', 1, 20), '2026-12-17', 4, 40);
    expect(dailyCompare(w, '2026-12-17')).toBe('어제 1위 → 오늘 최고 4위 ▼');
    const same = addDaily(addDaily(null, '2026-12-16', 2, 20), '2026-12-17', 2, 40);
    expect(dailyCompare(same, '2026-12-17')).toBe('어제 2위 → 오늘 최고 2위 (같음)');
    expect(dailyCompare(null, '2026-12-17')).toBeNull();
  });
});
