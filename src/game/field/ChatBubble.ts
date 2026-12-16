import { GameObjects, Scene } from 'phaser';
import type { Rect } from '../layout';
import { text } from '../theme';

/** 말풍선이 떠 있는 시간 (밀리초) */
export const BUBBLE_MS = 3500;
const MAX_W = 300;

/**
 * 온라인 판 채팅 말풍선 [제안]: 말한 사람의 깃발 칩 바로 아래에 잠깐 띄움.
 * 화면 밖으로 나가지 않게 좌우를 맞추고, 꼬리는 칩 가운데를 가리킴.
 */
export function chatBubble(scene: Scene, chip: Rect, msg: string, depth: number): GameObjects.Container {
  const W = scene.scale.width;
  const short = msg.length > 40 ? `${msg.slice(0, 39)}…` : msg;
  const label = text(scene, 0, 0, short, 18, '#2a1a0c', { fontStyle: 'bold', align: 'center', wordWrap: { width: MAX_W - 24, useAdvancedWrap: true } }).setOrigin(0.5, 0);
  const bw = Math.min(MAX_W, label.width + 24);
  const bh = label.height + 16;
  const cx = chip.x + chip.w / 2;
  const left = Math.max(8, Math.min(W - 8 - bw, cx - bw / 2));
  const top = chip.y + chip.h + 12;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.35).fillRoundedRect(left + 3, top + 4, bw, bh, 12);
  g.fillStyle(0xfff3d6, 1).fillRoundedRect(left, top, bw, bh, 12);
  g.lineStyle(2, 0xb8862c, 1).strokeRoundedRect(left, top, bw, bh, 12);
  g.fillStyle(0xfff3d6, 1).fillTriangle(cx - 9, top + 1, cx + 9, top + 1, cx, top - 10);
  g.lineStyle(2, 0xb8862c, 1).lineBetween(cx - 9, top, cx, top - 10).lineBetween(cx + 9, top, cx, top - 10);
  label.setPosition(left + bw / 2, top + 8);
  const c = scene.add.container(0, 0, [g, label]).setDepth(depth).setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 150 });
  scene.tweens.add({ targets: c, alpha: 0, delay: BUBBLE_MS, duration: 300, onComplete: () => c.destroy() });
  return c;
}
