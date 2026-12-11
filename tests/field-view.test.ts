import { describe, expect, it } from 'vitest';
import { resolveAssets } from '../src/game/assets';
import { clampScroll, coverFit, fitWorldToImage, scrollToCenter, worldLayout } from '../src/game/layout';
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
    expect(l.width).toBeGreaterThan(720 * 1.5);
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

  it('배경 그림이 더 길쭉하면 맵을 넓혀 그림 전체를 보이고, 칸은 그림 위 같은 자리에 남는다', () => {
    const l = worldLayout(RING_WOODS);
    const [iw, ih] = [1536, 1024];
    const wide = fitWorldToImage(l, iw, ih);
    expect(wide.width / wide.height).toBeCloseTo(iw / ih, 2);
    const before = coverFit(l.width, l.height, iw, ih);
    const after = coverFit(wide.width, wide.height, iw, ih);
    expect(Math.abs(after.x)).toBeLessThan(1);
    expect(Math.abs(after.y)).toBeLessThan(1);
    // 칸의 그림 좌표 = (월드 좌표 - 그림 왼쪽 위) / 배율 이 넓히기 전후로 같음
    for (const id of ['c00', 'c20', 'cn07', 'c41']) {
      expect((wide.pos[id].y - after.y) / after.scale).toBeCloseTo((l.pos[id].y - before.y) / before.scale, 0);
      expect((wide.pos[id].x - after.x) / after.scale).toBeCloseTo((l.pos[id].x - before.x) / before.scale, 0);
    }
    // 이미 비율이 맞으면 그대로
    expect(fitWorldToImage(wide, iw, ih)).toBe(wide);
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

describe('모바일 세로 화면 배치', () => {
  it('휴대폰 비율로 게임 높이를 정하고, 가로 창은 기본 높이', async () => {
    const { gameHeight, GAME_H_MIN, GAME_H_MAX } = await import('../src/game/layout');
    expect(gameHeight(390, 844)).toBe(Math.round((720 * 844) / 390)); // 19.5:9 폰 → 1558
    expect(gameHeight(360, 640)).toBe(GAME_H_MIN); // 16:9
    expect(gameHeight(300, 900)).toBe(GAME_H_MAX); // 아주 길쭉해도 상한
    expect(gameHeight(1920, 1080)).toBe(GAME_H_MIN); // PC 가로 창
    expect(gameHeight(0, 0)).toBe(GAME_H_MIN);
  });

  it('위 → 플레이어 → 판 → 아래 단추 순으로 겹치지 않고 화면을 다 쓴다', async () => {
    const { portraitLayout } = await import('../src/game/layout');
    for (const [h, n] of [
      [1280, 4],
      [1558, 4],
      [1280, 8],
      [1280, 2],
    ]) {
      const l = portraitLayout(h, n);
      expect(l.players.y).toBe(l.top.y + l.top.h);
      expect(l.board.y).toBeGreaterThanOrEqual(l.players.y + l.players.h);
      expect(l.board.y + l.board.h).toBe(l.dock.y);
      expect(l.dock.y + l.dock.h).toBe(h);
      // 판은 전투 무대(약 600×600)가 들어갈 만큼
      expect(l.board.h).toBeGreaterThanOrEqual(640);
      expect(l.board.w).toBe(720);
      expect(l.playerCols * (n > 4 ? 2 : 1)).toBeGreaterThanOrEqual(n);
    }
  });
});
