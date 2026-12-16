import { GameObjects, Scene } from 'phaser';
import { NEWS, markNewsSeen } from './news';
import { COLOR, button, text } from './theme';
import { onBack } from './backKey';

const TOP = 84;

/** 업데이트 소식 [제안]: 배포마다 무엇이 바뀌었는지. 위아래로 밀어 봄 */
export class NewsScene extends Scene {
  private list!: GameObjects.Container;
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number } | null = null;

  constructor() {
    super('news');
  }

  create(): void {
    const { width: W, height: H } = this.scale;
    markNewsSeen();
    this.scrollY = 0;
    this.add.rectangle(0, 0, W, H, COLOR.bg).setOrigin(0);
    this.list = this.add.container(0, 0);
    this.add.rectangle(0, 0, W, TOP - 8, COLOR.bg).setOrigin(0).setDepth(10);
    onBack(this, () => this.scene.start('title'));
    button(this, 12, 12, '◀ 처음', () => this.scene.start('title'), { w: 130, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 160, 38, '업데이트 소식', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);

    let y = TOP;
    NEWS.forEach((n, k) => {
      const date = n.id.slice(0, 10).replace(/-/g, '.');
      const items = n.items.map((it) => text(this, 52, 0, it, 18, COLOR.ink, { wordWrap: { width: W - 92, useAdvancedWrap: true } }));
      const h = 62 + items.reduce((t, x) => t + x.height + 10, 0) + 6;
      this.list.add(this.add.rectangle(12, y, W - 24, h, k === 0 ? 0x3a2a14 : COLOR.panelDark).setOrigin(0).setStrokeStyle(k === 0 ? 2 : 1, k === 0 ? COLOR.goldN : COLOR.line));
      this.list.add(text(this, 28, y + 16, `${date}${k === 0 ? '  · 최신' : ''}`, 17, COLOR.muted, { fontStyle: 'bold' }));
      this.list.add(text(this, W - 28, y + 14, n.title, 21, COLOR.gold, { fontStyle: '900' }).setOrigin(1, 0));
      let iy = y + 56;
      for (const t of items) {
        this.list.add(text(this, 32, iy, '•', 18, COLOR.gold, { fontStyle: 'bold' }));
        t.setY(iy);
        this.list.add(t);
        iy += t.height + 10;
      }
      y += h + 12;
    });
    this.maxScroll = Math.max(0, y + 12 - H);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => p.y > TOP && (this.drag = { y: p.y, start: this.scrollY }));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.drag && p.isDown && this.setScroll(this.drag.start - (p.y - this.drag.y)));
    this.input.on('pointerup', () => (this.drag = null));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.setScroll(this.scrollY + dy));
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.list.setY(-this.scrollY);
  }
}
