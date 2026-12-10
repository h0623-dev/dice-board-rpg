import { describe, expect, it } from 'vitest';
import { resolveAssets } from '../src/game/assets';
import { bandCuts, bestLayout, layoutBoard } from '../src/game/layout';
import { GATE_CORRIDOR } from '../src/rules';

const AREA = { x: 16, y: 60, w: 880, h: 500 };

describe('필드 배치', () => {
  it('관문 회랑을 갈림길을 자르지 않고 세 줄로 접는다', () => {
    // 갈림길1 = c09~c14 (x 9~16), 갈림길2 = c24~c29 (x 26~32)
    expect(bandCuts(GATE_CORRIDOR, 3)).toEqual([16, 32]);
    const l = layoutBoard(GATE_CORRIDOR, AREA);
    expect(l.bands.map((b) => b.reversed)).toEqual([false, true, false]);
    // 갈래 칸과 갈림·합류 칸이 같은 줄
    const bandOf = (id: string) => l.bands.findIndex((b) => GATE_CORRIDOR.tiles.find((t) => t.id === id)!.pos[0] <= b.to);
    for (const id of ['c09', 'u10', 'u13', 'l10', 'l15', 'c14']) expect(bandOf(id)).toBe(0);
    for (const id of ['c24', 'u25', 'u28', 'l29', 'c29']) expect(bandOf(id)).toBe(1);
  });

  it('모든 칸이 영역 안에 있고 서로 겹치지 않는다', () => {
    const l = layoutBoard(GATE_CORRIDOR, AREA);
    const pts = Object.values(l.pos);
    expect(pts).toHaveLength(GATE_CORRIDOR.tiles.length);
    for (const p of pts) {
      expect(p.x - l.tile / 2).toBeGreaterThanOrEqual(AREA.x);
      expect(p.x + l.tile / 2).toBeLessThanOrEqual(AREA.x + AREA.w);
      expect(p.y - l.tile / 2).toBeGreaterThanOrEqual(AREA.y);
      expect(p.y + l.tile / 2).toBeLessThanOrEqual(AREA.y + AREA.h);
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThanOrEqual(l.tile);
      }
    }
    expect(l.tile).toBeGreaterThanOrEqual(30);
  });

  it('휴대폰 판 영역에서는 칸이 가장 커지는 줄 수를 고르고, 겹치지 않는다', () => {
    const area = { x: 8, y: 64, w: 864, h: 608 };
    const l = bestLayout(GATE_CORRIDOR, area);
    expect(l.tile).toBeGreaterThanOrEqual(layoutBoard(GATE_CORRIDOR, area, 3).tile);
    expect(l.tile).toBeGreaterThanOrEqual(38);
    const pts = Object.values(l.pos);
    for (const p of pts) {
      expect(p.y + l.tile / 2).toBeLessThanOrEqual(area.y + area.h);
      expect(p.x - l.tile / 2).toBeGreaterThanOrEqual(area.x);
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThanOrEqual(l.tile);
    }
    // 줄이 바뀌는 곳은 같은 x에서 위아래로 이어짐
    const byX = new Map(GATE_CORRIDOR.tiles.map((t) => [t.pos[0] + ',' + t.pos[1], t.id]));
    for (const b of l.bands.slice(0, -1)) {
      const mainY = GATE_CORRIDOR.tiles.find((t) => t.id === GATE_CORRIDOR.start)!.pos[1];
      const [end, next] = [byX.get(b.to + ',' + mainY)!, byX.get(b.to + 1 + ',' + mainY)!];
      expect(Math.abs(l.pos[end].x - l.pos[next].x)).toBeLessThanOrEqual(l.tile * 1.5);
    }
  });

  it('줄이 바뀌는 곳은 위아래로 이어진다 (ㄹ자)', () => {
    const l = layoutBoard(GATE_CORRIDOR, AREA);
    // 첫 줄 끝(c14)과 둘째 줄 시작(c15)은 같은 오른쪽, 둘째 줄 끝(c29)과 셋째 줄 시작(c30)은 왼쪽
    expect(Math.abs(l.pos.c14.x - l.pos.c15.x)).toBeLessThan(l.tile);
    expect(Math.abs(l.pos.c29.x - l.pos.c30.x)).toBeLessThan(l.tile * 2);
    expect(l.pos.c15.y).toBeGreaterThan(l.pos.c14.y);
  });
});

describe('그림 찾기', () => {
  it('파일이 있는 manifest 항목만 쓰고, 없으면 플레이스홀더', () => {
    const urls = resolveAssets(
      [
        { id: 'chessman-piece-ragen', path: 'assets/images/chessmen/pieces/ragen.png' },
        { id: 'chessman-piece-belk', path: 'assets/images/chessmen/pieces/belk.png' },
      ],
      { '/assets/images/chessmen/pieces/ragen.png': '/built/ragen-abc.png' },
    );
    expect([...urls]).toEqual([['chessman-piece-ragen', '/built/ragen-abc.png']]);
  });
});
