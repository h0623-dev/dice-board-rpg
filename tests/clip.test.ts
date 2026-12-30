import { describe, expect, it } from 'vitest';
import { CLIP_FOOT, CLIP_HEAD, CLIP_TYPES, clipArea, clipFile, clipSize, clipTime, clipType } from '../src/game/clip';
import { portraitLayout } from '../src/game/layout';

describe('판 영상 찍기', () => {
  it('플레이어 줄과 판을 모두 담고, 위쪽 단추 줄과 아래 손패 자리는 담지 않는다 (가로·세로는 짝수)', () => {
    for (let h = 1280; h <= 1600; h += 7)
      for (const players of [2, 4, 5, 6]) {
        const L = portraitLayout(h, players);
        const a = clipArea(L);
        expect(a.y).toBe(L.top.y + L.top.h);
        expect(a.y).toBeLessThanOrEqual(L.players.y);
        expect(a.y + a.h).toBeLessThanOrEqual(L.dock.y);
        expect(L.dock.y - (a.y + a.h)).toBeLessThan(2);
        expect([a.w % 2, (a.h + CLIP_HEAD + CLIP_FOOT) % 2]).toEqual([0, 0]);
      }
  });

  it('되는 형식 가운데 메신저에서 잘 열리는 것을 먼저 고르고, 하나도 없으면 찍지 않는다', () => {
    expect(clipType(() => true)).toBe(CLIP_TYPES[0]);
    expect(clipType((t) => t.startsWith('video/webm'))).toBe('video/webm;codecs=vp8,opus');
    expect(clipType(() => false)).toBeNull();
    // 공유 창이 받게 꾸밈말 없는 종류와 맞는 이름
    for (const t of CLIP_TYPES) {
      const f = clipFile(t);
      expect(t.startsWith(f.type)).toBe(true);
      expect(f.name.endsWith(f.type.split('/')[1])).toBe(true);
    }
  });

  it('시간과 파일 크기를 말로 적는다', () => {
    expect([0, 7.9, 65, 180].map(clipTime)).toEqual(['0:00', '0:07', '1:05', '3:00']);
    expect([20_000, 1_000_000, 3_440_000, 9_960_000, 61_700_000].map(clipSize)).toEqual(['아주 작은 파일', '약 1메가', '약 3.4메가', '약 10메가', '약 62메가']);
  });
});
