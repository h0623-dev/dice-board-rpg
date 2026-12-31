import { GameObjects, Scene } from 'phaser';
import { assetId } from './assets';
import { coverImage } from './portrait';
import { DieView } from './field/Dice';
import { glow } from './field/BattleBackdrop';
import { SLOT_COLORS, SLOT_NAMES } from './roomParts';
import { ATTR_COLORS, COLOR, text } from './theme';

/**
 * 규칙 안내 여섯 장의 그림 [제안 2026-12-31]: 이미 있는 말·칸·속성 그림과 코드로 그린 주사위를 모아 한 장면씩.
 * (x, y)부터 w×h 안에 그림
 */
export function guideArt(scene: Scene, i: number, x: number, y: number, w: number, h: number): GameObjects.GameObject[] {
  const out: GameObjects.GameObject[] = [];
  const put = <T extends GameObjects.GameObject>(o: T): T => (out.push(o), o);
  const [cx, floor] = [x + w / 2, y + h - 14];
  const SKY: [number, number][] = [[0x3a2350, 0x8a4a2a], [0x1f3a5a, 0x3f7a6a], [0x4a2a1a, 0x9a6a2a], [0x5a1420, 0x1a2a5a], [0x241a3a, 0x3a2a5a], [0x1a1030, 0x8a5a1a]];
  const [a, b] = SKY[i] ?? SKY[0];
  const back = put(scene.add.graphics());
  back.fillGradientStyle(a, a, b, b, 1).fillRect(x, y, w, h);
  const has = (k: string) => scene.textures.exists(k);
  const piece = (id: string, px: number, size: number, flip = false, up = 0) => {
    const key = assetId.piece(id);
    if (!has(key)) return;
    put(scene.add.ellipse(px, floor - 2, size * 0.5, size * 0.12, 0x000000, 0.4));
    const img = put(scene.add.image(px, floor - up, key).setOrigin(0.5, 1).setFlipX(flip));
    img.setScale(size / img.height);
  };
  const icon = (key: string, px: number, py: number, size: number) => has(key) && put(scene.add.image(px, py, key).setDisplaySize(size, size));
  const map = (alpha: number) => has(assetId.map('grand-march')) && put(coverImage(scene, assetId.map('grand-march'), x, y, w, h, 0.45).setAlpha(alpha));
  if (i === 0) {
    map(0.55);
    put(glow(scene, x + w * 0.76, y + h * 0.45, w * 0.47, h, 0xffc860, 0.9));
    icon('tile-icon-goal', x + w * 0.76, y + h * 0.5, h * 0.8);
    piece('gren', x + w * 0.3, h * 0.8);
  } else if (i === 1) {
    map(0.75);
    piece('kay', x + w * 0.24, h * 0.76);
    put(new DieView(scene, x + w * 0.58, y + h * 0.56, h * 0.36).face(5).setAngle(-9));
    put(new DieView(scene, x + w * 0.83, y + h * 0.42, h * 0.3).face(2).setAngle(12));
  } else if (i === 2) {
    (['attack', 'defense', 'intellect'] as const).forEach((slot, k) => {
      const px = x + w * (0.2 + k * 0.3);
      piece(['ragen', 'bram', 'ophel'][k], px, h * 0.72, false, 22);
      put(scene.add.rectangle(px, y + h - 17, w * 0.27, 28, SLOT_COLORS[slot]));
      put(text(scene, px, y + h - 17, SLOT_NAMES[slot], 18, '#ffffff', { fontStyle: '900' }).setOrigin(0.5));
    });
  } else if (i === 3) {
    back.fillStyle(0x7a1c26, 1).fillTriangle(x, y, x + w * 0.62, y, x, y + h).fillTriangle(x + w * 0.62, y, x + w * 0.38, y + h, x, y + h);
    piece('ragen', x + w * 0.24, h * 0.86);
    piece('falk', x + w * 0.77, h * 0.86, true);
    put(glow(scene, cx, y + h * 0.5, w * 0.5, h * 0.9, 0xffe0a0, 0.8));
    icon('tile-icon-arena', cx, y + h * 0.5, h * 0.52);
  } else if (i === 4) {
    (['sword', 'cup', 'wand', 'disk'] as const).forEach((k, n) => {
      const [px, py] = [x + w * (0.27 + (n % 2) * 0.46), y + h * (0.29 + Math.floor(n / 2) * 0.43)];
      put(scene.add.circle(px, py, h * 0.19, ATTR_COLORS[k]).setStrokeStyle(3, COLOR.goldN));
      icon(`tile-icon-attr-${k}`, px, py, h * 0.33);
    });
  } else {
    put(glow(scene, cx, y + h * 0.55, w, h * 0.9, 0xffb040, 1));
    piece('vivian', cx, h * 0.8, false, 10);
    const g = put(scene.add.graphics());
    g.fillStyle(0x160a08, 0.9).fillRoundedRect(x + 20, y + h - 24, w - 40, 15, 7).fillStyle(COLOR.goldN, 1).fillRoundedRect(x + 23, y + h - 21, w - 46, 9, 4);
  }
  return out;
}
