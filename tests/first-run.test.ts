import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  class Any {}
  return { Scene: Any, GameObjects: new Proxy({}, { get: () => Any }), Math: {}, Input: { Events: {} }, Scenes: { Events: {} }, Textures: { FilterMode: {} }, BlendModes: {} };
});
const { offersLesson } = await import('../src/game/PrologueScene');

describe('첫 실행: 배우기 권하기 [제안 2026-12-31]', () => {
  it('처음인 사람에게만, 초대·공유 주소로 온 사람은 바로 그 일로', () => {
    expect(offersLesson(false, 0, false)).toBe(true);
    expect(offersLesson(false, 0, true)).toBe(false);
    expect(offersLesson(true, 0, false)).toBe(false);
    expect(offersLesson(false, 3, false)).toBe(false);
  });
});
