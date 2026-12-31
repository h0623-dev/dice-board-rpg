import { describe, expect, it } from 'vitest';
import { SHARP_MAX, Tuner, WINDOW, firstCap, sharpScale, stepDown } from '../src/game/sharp';

describe('또렷한 화면', () => {
  it('휴대폰 화면의 점 수에 꼭 맞고, 1보다 작거나 상한을 넘지 않음', () => {
    expect(sharpScale(360, 3, SHARP_MAX)).toBe(1.5); // 1080점 휴대폰
    expect(sharpScale(412, 3.5, SHARP_MAX)).toBe(2); // 1442점 휴대폰
    expect(sharpScale(360, 1, SHARP_MAX)).toBe(1); // 작은 창
    expect(sharpScale(360, 3, 1)).toBe(1); // 끔
    expect(sharpScale(Number.NaN, 3, SHARP_MAX)).toBe(1);
  });

  it('메모리가 작은 휴대폰은 끈 채로 시작하고, 모르면 켠 채로', () => {
    expect([firstCap(1), firstCap(2), firstCap(4), firstCap(undefined)]).toEqual([1, 1, SHARP_MAX, SHARP_MAX]);
  });

  it('한 단계씩 내려가고 1에서 멈춤', () => {
    expect(stepDown(2)).toBe(1.5);
    expect(stepDown(1.7)).toBe(1.5);
    expect(stepDown(1.5)).toBe(1);
    expect(stepDown(1)).toBeNull();
  });

  const feed = (t: Tuner, ms: number, now: number, windows: number): number | null => {
    for (let i = 0; i < WINDOW * windows; i++) {
      const next = t.feed(ms, now);
      if (next !== null) return next;
    }
    return null;
  };

  it('넉넉하면 그대로, 이어서 버거우면 한 단계 낮춤', () => {
    const t = new Tuner();
    expect(feed(t, 16.7, 2, 5)).toBeNull();
    expect(feed(t, 40, 2, 1)).toBeNull();
    expect(feed(t, 40, 2, 1)).toBe(1.5);
    // 낮춰서 빨라졌으면 그대로 둠
    expect(feed(t, 17, 1.5, 5)).toBeNull();
    expect(t.done).toBe(false);
  });

  it('낮춰도 빨라지지 않으면 되돌리고 그만둠 (1초 30번으로 묶인 휴대폰)', () => {
    const t = new Tuner();
    expect(feed(t, 33.3, 2, 2)).toBe(1.5);
    expect(feed(t, 33.3, 1.5, 2)).toBe(2);
    expect(t.done).toBe(true);
    expect(feed(t, 60, 2, 4)).toBeNull();
  });

  it('가끔 길게 멈춘 것은 세지 않음', () => {
    const t = new Tuner();
    for (let i = 0; i < WINDOW * 6; i++) expect(t.feed(i % 5 ? 16 : 300, 2)).toBeNull();
  });
});
