import { describe, expect, it } from 'vitest';
import { GUIDE_SECTIONS } from '../src/rules';
import { LOBBY_GAP, roomSpots } from '../src/game/layout';

describe('온라인 방 자리', () => {
  it('어느 폰 비율, 어느 경기 방식에서도 겹치지 않고 채팅이 네 줄은 보임', () => {
    for (let H = 1280; H <= 1600; H += 20)
      for (const rows of [2, 3]) {
        const s = roomSpots(H, rows);
        expect(s.mine.y).toBeGreaterThanOrEqual(s.map.y + s.map.h + 8);
        expect(s.seats.y).toBeGreaterThanOrEqual(s.mine.y + s.mine.h + 8);
        expect(s.chat.y).toBeGreaterThanOrEqual(s.seats.y + rows * (s.seats.h + LOBBY_GAP));
        // 혼자 기다릴 때 나오는 줄(66)을 빼고도 네 줄
        expect(s.chat.h - 66).toBeGreaterThanOrEqual(4 * 28);
        expect(s.input + 56).toBeLessThanOrEqual(s.start - 8);
        expect(s.start + 84).toBeLessThanOrEqual(H - 12);
      }
  });
});

describe('규칙 안내', () => {
  it('접었을 때 한 줄은 짧고, 여섯 장', () => {
    expect(GUIDE_SECTIONS.length).toBe(6);
    for (const s of GUIDE_SECTIONS) expect(s.brief.length).toBeLessThanOrEqual(24);
  });
});
