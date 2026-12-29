import { GameObjects, Scene, type Input } from 'phaser';
import { ALWAYS_ON, LENS_ZOOM, lensSide, lensView, type LensSide } from './lens';
import { COLOR, text } from './theme';

const CAMERA = 'lens';
const TAB = { w: 46, h: 76 };

/**
 * 돋보기 [제안 2026-12-29]: 늘 켜져 있는 장면 (가로 화면 안내 바로 아래). 켜 두면 화면 옆에 손잡이가 보이고,
 * 누른 채 끌면 손가락 밑이 두 배로 보임. 놓으면 사라지고, 그동안 아래 화면은 눌리지 않음.
 * 크게 보이는 것은 사진이 아니라 보이는 장면마다 잠깐 붙인 두 번째 카메라라 글자가 또렷하고 움직임도 그대로 보임.
 */
export class LensScene extends Scene {
  private tab: GameObjects.Container | null = null;
  private drawn: LensSide = 'off';
  private finger: Input.Pointer | null = null;
  private downAt = { x: 0, y: 0, moved: false };
  /** 끄는 동안 아래 화면이 눌리거나 밀리지 않게 막음 */
  private cover!: GameObjects.Rectangle;
  private frame!: GameObjects.Graphics;
  private hint: GameObjects.Text | null = null;

  constructor() {
    super({ key: 'lens', active: true });
  }

  create(): void {
    this.cover = this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0).setOrigin(0).setInteractive().setVisible(false);
    this.frame = this.add.graphics().setDepth(2);
  }

  update(): void {
    // 처음 그림을 받는 동안(아직 볼 화면이 없을 때)은 손잡이를 감춤
    const side = lensSide() !== 'off' && this.screens().length ? lensSide() : 'off';
    if (side !== this.drawn) this.drawTab(side);
    if (!this.finger) return;
    if (this.finger.isDown) this.look();
    else this.put();
  }

  private drawTab(side: LensSide): void {
    this.put();
    this.drawn = side;
    this.tab?.destroy();
    this.tab = null;
    if (side === 'off') return;
    const { w, h } = TAB;
    const right = side === 'right';
    const g = this.add.graphics();
    const r = right ? { tl: 16, bl: 16, tr: 0, br: 0 } : { tl: 0, bl: 0, tr: 16, br: 16 };
    g.fillStyle(0x24170e, 0.86).fillRoundedRect(0, 0, w, h, r).lineStyle(2, COLOR.goldN, 0.9).strokeRoundedRect(0, 0, w, h, r);
    // 돋보기 그림: 둥근 알과 자루
    g.lineStyle(5, 0xfff3d6).strokeCircle(w / 2 - 2, h / 2 - 7, 11).lineBetween(w / 2 + 6, h / 2 + 2, w / 2 + 13, h / 2 + 11);
    const hit = this.add.rectangle(w / 2, h / 2, w + 18, h + 16, 0x000000, 0).setInteractive();
    hit.on('pointerdown', (p: Input.Pointer) => this.pick(p));
    this.tab = this.add.container(right ? this.scale.width - w : 0, Math.round(this.scale.height * 0.36), [g, hit]).setDepth(1);
  }

  private pick(p: Input.Pointer): void {
    if (this.finger) return;
    this.finger = p;
    this.downAt = { x: p.x, y: p.y, moved: false };
    this.cover.setVisible(true);
    this.tab?.setAlpha(0.35);
    this.hint?.destroy();
    this.hint = null;
    this.look();
  }

  /** 놓음: 붙였던 카메라를 모두 떼고 처음대로. 끌지 않고 뗐으면 쓰는 법을 알려 줌 */
  private put(): void {
    if (!this.finger) return;
    this.finger = null;
    for (const s of this.game.scene.scenes) {
      const cam = s.sys.cameras?.getCamera(CAMERA);
      if (cam) s.sys.cameras.remove(cam);
    }
    this.frame.clear();
    this.cover.setVisible(false);
    this.tab?.setAlpha(1);
    if (!this.downAt.moved) this.explain();
  }

  private look(): void {
    const p = this.finger!;
    if (Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) > 24) this.downAt.moved = true;
    const { spot, box } = lensView(p.x, p.y, this.scale.width, this.scale.height);
    this.screens().forEach((s, i) => {
      let cam = s.sys.cameras.getCamera(CAMERA);
      if (!cam) {
        cam = s.sys.cameras.add(box.x, box.y, box.w, box.h, false, CAMERA).setZoom(LENS_ZOOM);
        // 누름은 늘 원래 화면대로
        cam.inputEnabled = false;
      }
      // 맨 아래 화면은 바탕을 칠해 뒤가 비치지 않게 (바탕 없이 게임 바탕색에 기대는 화면이 있음)
      if (i === 0) cam.setBackgroundColor(COLOR.bg);
      cam.setPosition(box.x, box.y).centerOn(spot.x + spot.w / 2, spot.y + spot.h / 2);
    });
    this.frame.clear();
    this.frame.lineStyle(7, 0x24170e, 0.7).strokeRect(spot.x + 1, spot.y + 1, spot.w - 2, spot.h - 2);
    this.frame.lineStyle(3, COLOR.goldN).strokeRect(spot.x + 1, spot.y + 1, spot.w - 2, spot.h - 2);
    this.frame.lineStyle(10, 0x24170e).strokeRect(box.x - 4, box.y - 4, box.w + 8, box.h + 8);
    this.frame.lineStyle(3, COLOR.goldN).strokeRect(box.x - 1, box.y - 1, box.w + 2, box.h + 2);
  }

  /** 지금 보이는 화면들 (판 위에 규칙 안내를 띄우면 둘) */
  private screens(): Scene[] {
    return this.game.scene.scenes.filter((s) => {
      const { settings } = s.sys;
      return settings.key !== 'boot' && !ALWAYS_ON.has(settings.key) && settings.visible && (s.sys.isActive() || s.sys.isPaused());
    });
  }

  private explain(): void {
    const tab = this.tab;
    if (!tab) return;
    const right = this.drawn === 'right';
    const t = text(this, right ? tab.x - 12 : TAB.w + 12, tab.y + TAB.h / 2, '누른 채 끌면 크게 보여요', 22, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120aee', padding: { x: 14, y: 10 } }).setOrigin(right ? 1 : 0, 0.5).setDepth(3);
    this.hint = t;
    this.tweens.add({ targets: t, alpha: 0, delay: 1600, duration: 400, onComplete: () => t.destroy() });
  }
}
