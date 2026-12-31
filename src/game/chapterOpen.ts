import type { GameObjects, Scene } from 'phaser';
import { CHAPTERS } from '../rules';
import { assetId } from './assets';
import { calm } from './calm';
import { lateImage, sceneArt } from './chrome';
import { sfx } from './sfx';
import { sharpest } from './sharpArt';
import { COLOR, button, fitText, onPress, text } from './theme';

/** 장마다 첫머리에 서 있는 인물 (글귀에 나오는 사람). 둘이면 왼쪽, 오른쪽 */
export const CHAPTER_CAST: Record<string, readonly [string] | readonly [string, string]> = {
  'ring-woods': ['trainee-mage'],
  'gate-corridor': ['rokan'],
  'spiral-fort': ['graum', 'orsi'],
  'crimson-arena': ['ragen', 'vivian'],
  'mirror-garden': ['serin', 'ophel'],
  'grand-march': ['rokan', 'bardos'],
  'three-beacons': ['kaelen', 'serin'],
};

/**
 * 장 첫머리 [제안: 기획서 2-4절, 2026-12-31 화면 전체로]: 그 맵의 싸움터 풍경 앞에 이야기의 인물이 서고,
 * 장 번호와 제목이 새겨진 뒤 글귀 셋이 차례로 나옴. 아무 데나 누르면 글을 다 보여 주고, 한 번 더 누르면 시작
 */
export function chapterOpening(scene: Scene, mapId: string, mapName: string, done: () => void): GameObjects.Container {
  const ch = CHAPTERS[mapId];
  const { width: W, height: H } = scene.scale;
  const hit = scene.add.rectangle(0, 0, W, H, 0x0c0705).setOrigin(0).setInteractive();
  const back = scene.add.container(0, 0);
  const crew = scene.add.container(0, 0);
  const view = sceneArt(scene, assetId.battleScene(mapId), 0xffffff);
  if (view) back.add(view);
  // 처음에는 아직 안 왔을 수 있어, 맵 그림을 어둡게 깔아 둠
  const land = assetId.map(mapId);
  if (!view?.visible && scene.textures.exists(land)) {
    const img = scene.add.image(W / 2, H / 2, land).setTint(0x8a7f86);
    back.addAt(img.setScale(Math.max(W / img.width, H / img.height)), 0);
  }
  const foot = H * 0.605;
  const cast = CHAPTER_CAST[mapId] ?? [];
  cast.forEach((id, i) => {
    const side = cast.length === 1 ? 0 : i ? 1 : -1;
    const x = W / 2 + side * W * 0.23;
    const img = lateImage(scene, sharpest(scene, assetId.piece(id)), (o) => {
      o.setOrigin(0.5, 1).setPosition(x, foot).setFlipX(side < 0);
      o.setScale((H * (cast.length === 1 ? 0.45 : 0.4)) / o.height);
      // 그림은 원래 왼쪽을 봄: 왼쪽 사람을 뒤집어 서로 마주 보게
      if (!calm()) scene.tweens.add({ targets: o.setX(x + (side || -1) * 190), x, duration: 620, delay: 120 + i * 160, ease: 'Cubic.easeOut' });
    });
    // 말 그림은 발밑이 조금 비어 있음
    crew.add([scene.add.ellipse(x, foot - H * 0.028, W * 0.34, 36, 0x000000, 0.4), ...(img ? [img] : [])]);
  });
  // 글 자리로 갈수록 어둡게
  const dark = scene.add.graphics();
  dark.fillGradientStyle(0x0c0705, 0x0c0705, 0x0c0705, 0x0c0705, 0, 0, 0.94, 0.94).fillRect(0, H * 0.46, W, H * 0.16);
  dark.fillStyle(0x0c0705, 0.94).fillRect(0, H * 0.62, W, H * 0.38);
  const y0 = H * 0.605;
  const no = text(scene, W / 2, y0, `${ch.no === 0 ? '외전' : `제${ch.no}장`} · ${mapName}`, 23, COLOR.muted, { fontStyle: 'bold', stroke: '#0c0705', strokeThickness: 6 }).setOrigin(0.5);
  const title = fitText(text(scene, W / 2, y0 + 52, ch.title, 54, COLOR.gold, { fontStyle: '900', stroke: '#1a0a06', strokeThickness: 10 }).setOrigin(0.5), W - 60);
  const bar = scene.add.rectangle(W / 2, y0 + 98, W * 0.5, 3, COLOR.brass);
  let y = y0 + 122;
  const lines = ch.lines.map((l) => {
    const t = text(scene, W / 2, y, l, 23, COLOR.ink, { align: 'center', wordWrap: { width: W - 80 }, lineSpacing: 6 }).setOrigin(0.5, 0).setAlpha(0);
    y += t.height + 14;
    return t;
  });
  const c = scene.add.container(0, 0, [hit, back, crew, dark, no, title, bar, ...lines]).setDepth(980).setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 300 });
  sfx.drum(scene);
  if (!calm()) {
    scene.tweens.add({ targets: title.setScale(title.scaleX * 1.25), scale: title.scaleX / 1.25, duration: 420, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: bar.setScale(0, 1), scaleX: 1, delay: 160, duration: 420, ease: 'Cubic.easeOut' });
  }
  lines.forEach((t, i) => scene.tweens.add({ targets: t, alpha: 1, delay: 700 + i * 800, duration: 500 }));
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    scene.tweens.add({ targets: c, alpha: 0, duration: 250, onComplete: () => (c.destroy(), done()) });
  };
  c.add(button(scene, W / 2 - 150, H - 112, '시작', close, { w: 300, h: 76, align: 'center', size: 30 }));
  onPress(hit, () => {
    if (lines.every((t) => t.alpha >= 1)) return close();
    for (const t of lines) {
      scene.tweens.killTweensOf(t);
      t.setAlpha(1);
    }
  });
  return c;
}
