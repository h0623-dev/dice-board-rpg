// 자리 무늬 [제안 2026-12-29]: 색을 구별하기 어려운 사람도 누구 말인지 알 수 있게, 자리 색마다 도형 하나씩.
// 위쪽 이름 칩, 말 발밑, 작은 지도, 결과표, 그래프에 같은 무늬를 씀. 팀전은 색처럼 같은 편이 같은 무늬
import { GameObjects, Scene } from 'phaser';
import { COLOR, PLAYER_COLORS, playerColor, playerSeat } from './theme';

type P = { x: number; y: number };

const ring = (n: number, turn: number, r = 1): P[] => Array.from({ length: n }, (_, i) => ({ x: r * Math.cos(((turn + (360 * i) / n) * Math.PI) / 180), y: r * Math.sin(((turn + (360 * i) / n) * Math.PI) / 180) }));

/** 자리 차례(PLAYER_COLORS와 같은 차례)대로 반지름 1짜리 도형. 작게 그려도 갈리게 모양이 뚜렷이 다른 것부터 */
export const SEAT_SHAPES: readonly (readonly P[])[] = [
  // 마름모
  [{ x: 0, y: -1.1 }, { x: 0.85, y: 0 }, { x: 0, y: 1.1 }, { x: -0.85, y: 0 }],
  // 동그라미
  ring(20, 0, 0.92),
  // 세모
  [{ x: 0, y: -1 }, { x: 1.05, y: 0.85 }, { x: -1.05, y: 0.85 }],
  // 네모
  [{ x: -0.85, y: -0.85 }, { x: 0.85, y: -0.85 }, { x: 0.85, y: 0.85 }, { x: -0.85, y: 0.85 }],
  // 십자
  [[-0.38, -1], [0.38, -1], [0.38, -0.38], [1, -0.38], [1, 0.38], [0.38, 0.38], [0.38, 1], [-0.38, 1], [-0.38, 0.38], [-1, 0.38], [-1, -0.38], [-0.38, -0.38]].map(([x, y]) => ({ x, y })),
  // 별
  ring(10, -90, 1).map((p, i) => (i % 2 ? { x: p.x * 0.5, y: p.y * 0.5 } : { x: p.x * 1.2, y: p.y * 1.2 })),
  // 뒤집힌 세모
  [{ x: 0, y: 1 }, { x: -1.05, y: -0.85 }, { x: 1.05, y: -0.85 }],
  // 가로 막대
  [{ x: -1.1, y: -0.45 }, { x: 1.1, y: -0.45 }, { x: 1.1, y: 0.45 }, { x: -1.1, y: 0.45 }],
];

/** 무늬 하나를 그림. 가는 어두운 테를 둘러 어떤 바탕에서도 보이게 */
export function drawSeatShape(g: GameObjects.Graphics, seat: number, x: number, y: number, r: number, fill: number, line = 2): void {
  const pts = SEAT_SHAPES[seat % SEAT_SHAPES.length].map((p) => ({ x: x + p.x * r, y: y + p.y * r }));
  g.lineStyle(line * 2, COLOR.outline, 1).strokePoints(pts, true, true);
  g.fillStyle(fill, 1).fillPoints(pts, true);
}

/** 자리 색 네모 안에 흰 무늬 (결과표·목록의 색 네모 자리). x는 왼쪽, y는 가운데 */
export function seatBadge(scene: Scene, x: number, y: number, size: number, pid: number): GameObjects.Graphics {
  return badge(scene, x, y, size, size, playerColor(pid), playerSeat(pid));
}

/** 대기방처럼 판이 아직 없을 때: 자리(팀전이면 편) 번호로 */
export function seatStrip(scene: Scene, x: number, y: number, w: number, h: number, seat: number): GameObjects.Graphics {
  return badge(scene, x, y + h / 2, w, h, PLAYER_COLORS[seat % PLAYER_COLORS.length], seat);
}

function badge(scene: Scene, x: number, cy: number, w: number, h: number, color: number, seat: number): GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(color, 1).fillRect(x, cy - h / 2, w, h);
  g.lineStyle(1, COLOR.outline, 1).strokeRect(x, cy - h / 2, w, h);
  drawSeatShape(g, seat, x + w / 2, cy, w * 0.29, 0xffffff, 1);
  return g;
}
