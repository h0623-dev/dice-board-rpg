import type { GameObjects, Scene } from 'phaser';
import { calm } from './calm';
import { COLOR } from './theme';

/** 눌러 볼 곳 표시 [제안 2026-12-28]: 금빛 테두리가 숨 쉬듯 커지고, 위에서 화살표가 콕콕 가리킴. x·y는 네모의 왼쪽 위 */
export function pointer(scene: Scene, x: number, y: number, w: number, h: number, radius = 14): GameObjects.Container {
  const ring = scene.add.graphics();
  ring.lineStyle(9, 0x000000, 0.35).strokeRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, radius);
  ring.lineStyle(5, COLOR.goldN, 1).strokeRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, radius);
  const arrow = scene.add.triangle(0, -h / 2 - 24, 0, 0, 36, 0, 18, 24, COLOR.goldN).setStrokeStyle(4, 0x3a1a08);
  const c = scene.add.container(x + w / 2, y + h / 2, [ring, arrow]);
  const tweens = [
    scene.tweens.add({ targets: ring, alpha: 0.35, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' }),
    ...(calm() ? [] : [scene.tweens.add({ targets: arrow, y: arrow.y - 14, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' })]),
  ];
  c.once('destroy', () => tweens.forEach((t) => t.remove()));
  return c;
}
