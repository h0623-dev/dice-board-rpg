import { GameObjects, Scene } from 'phaser';
import { CHESSMEN } from '../rules';
import { assetId } from './assets';
import { calm } from './calm';
import { embers, glow } from './field/BattleBackdrop';
import { loadSave } from './save';
import { sfx } from './sfx';
import { COLOR, onPress, text } from './theme';

/** 만든 사람들 글: 실제 이름은 적지 않음 (공개 저장소) */
const ROLL: [string, string[]][] = [
  ['함께 걸은 이들', ['니아 · 그렌 · 케이 · 테사', '피아 · 팔크 · 베스나 · 라겐', '비비안 · 오필 · 다로 · 카일렌']],
  ['길을 막아선 이들', ['브람 · 이보 · 휴고 · 세린', '테오드릭 · 아우렐 · 바르도스']],
  ['이야기와 규칙', ['굴려라 기사단 제작진']],
  ['그림', ['인공지능 화가와 함께 그렸습니다']],
  ['글꼴', ['프리텐다드']],
  ['고마운 분들', ['주사위 하나에 웃고 울던', '모든 소환사에게']],
];

/** 만든 사람들 [제안 2026-12-31]: 밤이 새벽으로 밝아지고, 글이 올라가는 동안 체스맨들이 줄지어 달려감. 누르면 빨라지고(또 누르면 제 빠르기) 「넘기기」로 끝냄 */
export function playCredits(scene: Scene, done: () => void): void {
  const { width: W, height: H } = scene.scale;
  const back = scene.add.rectangle(0, 0, W, H, 0x0b0914).setOrigin(0).setInteractive();
  const dawn = scene.add.graphics().setAlpha(0);
  dawn.fillGradientStyle(0x35406e, 0x35406e, 0xf0a868, 0xf0a868, 1, 1, 1, 1).fillRect(0, 0, W, H * 0.82);
  const sun = glow(scene, W / 2, H * 0.82, W * 1.5, W * 1.2, 0xffd890, 0);
  const land = scene.add.graphics();
  land.fillStyle(0x1a1420, 1).fillRect(0, H * 0.82, W, H * 0.18).fillStyle(0x2a2030, 1).fillRect(0, H * 0.82, W, 6);
  const c = scene.add.container(0, 0, [back, dawn, sun]).setDepth(900).setAlpha(0);
  if (!calm()) c.add(embers(scene, 0, W, H * 0.5, H * 0.82));
  // 올라가는 글
  const roll = scene.add.container(0, H * 0.84);
  let y = 0;
  const line = (value: string, size: number, color: string, gap: number, bold = false): void => {
    roll.add(text(scene, W / 2, y, value, size, color, { fontStyle: bold ? '900' : 'bold', stroke: '#140a10', strokeThickness: 6, align: 'center' }).setOrigin(0.5));
    y += gap;
  };
  line('굴려라 기사단', 64, COLOR.gold, 66, true);
  line('등불 전쟁 연대기', 27, COLOR.ink, 150);
  for (const [head, names] of ROLL) {
    line(head, 22, '#ffd9a0', 48);
    names.forEach((n) => line(n, 30, '#ffffff', 48, true));
    y += 70;
  }
  line('긴 밤을 끝낸 소환사', 24, '#ffd9a0', 60);
  const last = y;
  line(loadSave().name || '이름 없는 소환사', 60, COLOR.gold, 0, true);
  // 글은 땅 너머에서 떠오름
  c.add([roll, land]);
  // 땅 위를 달리는 행렬
  const ground = H * 0.875;
  const parade: GameObjects.Image[] = [];
  const order = [...CHESSMEN].filter((m) => scene.textures.exists(assetId.piece(m.id)));
  let next = 0;
  const rollMs = 27000;
  if (order.length) {
    const spawn = scene.time.addEvent({
      delay: calm() ? 1400 : 560,
      loop: true,
      callback: () => {
        const m = order[next++ % order.length];
        const img = scene.add.image(-80, ground, assetId.piece(m.id)).setOrigin(0.5, 1);
        img.setScale(150 / img.height);
        c.addAt(img, c.getIndex(land) + 1);
        parade.push(img);
        scene.tweens.add({ targets: img, x: W + 90, duration: 4600, onComplete: () => img.destroy() });
        if (!calm()) scene.tweens.add({ targets: img, y: ground - 20, angle: 5, duration: 210, yoyo: true, repeat: -1, ease: 'Quad.easeOut' });
      },
    });
    c.once('destroy', () => spawn.remove());
  }
  let over = false;
  const end = (): void => {
    if (over) return;
    over = true;
    scene.tweens.killTweensOf([c, roll, dawn, sun, ...parade]);
    scene.tweens.add({ targets: c, alpha: 0, duration: 500, onComplete: () => (c.destroy(), done()) });
  };
  sfx.horn(scene, true);
  scene.tweens.add({ targets: c, alpha: 1, duration: 700 });
  scene.tweens.add({ targets: dawn, alpha: 1, duration: rollMs * 0.8 });
  scene.tweens.add({ targets: sun, alpha: 0.9, delay: rollMs * 0.3, duration: rollMs * 0.6 });
  const move = scene.tweens.add({ targets: roll, y: H * 0.4 - last, duration: rollMs, onComplete: () => scene.time.delayedCall(2600, end) });
  let quick = false;
  back.on('pointerdown', () => move.setTimeScale((quick = !quick) ? 4 : 1));
  const skip = text(scene, W - 24, 38, '넘기기', 22, COLOR.ink, { fontStyle: 'bold', stroke: '#140a10', strokeThickness: 5, padding: { x: 16, y: 12 } }).setOrigin(1, 0.5);
  onPress(skip.setInteractive({ useHandCursor: true }), end);
  c.add(skip);
}
