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
