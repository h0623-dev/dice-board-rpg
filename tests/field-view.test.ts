import { describe, expect, it } from 'vitest';
import { resolveAssets } from '../src/game/assets';
import { clampScroll, coverFit, scrollToCenter, worldLayout } from '../src/game/layout';
import { GATE_CORRIDOR, RING_WOODS } from '../src/rules';

describe('필드 배치 (비스듬히 본 큰 맵)', () => {
  it('맵 좌표를 월드 px로: 가로는 칸 단위, 세로는 눌러서', () => {
    const l = worldLayout(RING_WOODS, 80, 0.6, 2);
    expect(Object.keys(l.pos)).toHaveLength(RING_WOODS.tiles.length);
    // c00 (5, 18)과 c01 (5, 17): 같은 x, 세로 1칸 = 80 × 0.6 = 48px
    expect(l.pos.c00.x).toBe(l.pos.c01.x);
    expect(l.pos.c00.y - l.pos.c01.y).toBe(48);
    // 모든 칸이 월드 안 (가장자리 여백 2칸)
    for (const p of Object.values(l.pos)) {
      expect(p.x).toBeGreaterThanOrEqual(160);
      expect(p.x).toBeLessThanOrEqual(l.width - 160);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(l.height);
    }
  });

  it('세 고리 숲길은 휴대폰 판 영역보다 커서 카메라가 움직여야 한다 (원작처럼 큰 맵)', () => {
    const l = worldLayout(RING_WOODS);
    expect(l.width).toBeGreaterThan(864 * 1.5);
    expect(l.height).toBeGreaterThan(600);
  });

  it('발판끼리 겹치지 않는다 (가장 가까운 두 칸도 발판 폭의 85% 이상 떨어짐)', () => {
    for (const map of [RING_WOODS, GATE_CORRIDOR]) {
      const l = worldLayout(map);
      const pts = Object.values(l.pos);
      let min = Infinity;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          // 눌린 세로를 되돌려 땅 위 거리로 비교
          min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, (pts[i].y - pts[j].y) / l.squash));
        }
      }
      expect(min, map.id).toBeGreaterThanOrEqual(l.unit * 0.85);
    }
  });

  it('카메라는 맵 밖을 보여 주지 않고, 맵이 작은 쪽은 가운데 둔다', () => {
    const world = { width: 2000, height: 600 };
    const view = { w: 864, h: 600 };
    expect(clampScroll(-50, 10, view, world)).toEqual({ x: 0, y: 0 });
    expect(clampScroll(5000, 0, view, world)).toEqual({ x: 2000 - 864, y: 0 });
    expect(clampScroll(0, 0, view, { width: 500, height: 300 })).toEqual({ x: (500 - 864) / 2, y: (300 - 600) / 2 });
    expect(scrollToCenter(1000, 300, view, world)).toEqual({ x: 1000 - 432, y: 0 });
  });

  it('배경 그림은 맵을 꽉 채우고 넘치는 쪽을 가운데 기준으로 자른다 (배치 안내도와 같은 계산)', () => {
    // 맵 2000×1000, 그림 1500×1000 → 가로에 맞춰 4/3배, 세로 1333 중 위아래 167씩 잘림
    const f = coverFit(2000, 1000, 1500, 1000);
    expect(f.scale).toBeCloseTo(4 / 3);
    expect(f.x).toBe(0);
    expect(f.y).toBeCloseTo(-166.67, 1);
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
