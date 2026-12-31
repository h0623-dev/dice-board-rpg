import { GameObjects, Scene } from 'phaser';
import { NEWS, markNewsSeen } from './news';
import { COLOR, button, fitText, text } from './theme';
import { onBack } from './backKey';
import { Scroller } from './scroller';

const TOP = 84;

/** 업데이트 소식 [제안]: 배포마다 무엇이 바뀌었는지. 위아래로 밀어 봄 */
export class NewsScene extends Scene {
  private list!: GameObjects.Container;
  private scroller!: Scroller;
  /** 여기까지 만듦: 몇째 소식, 아래 끝 */
  private made = 0;
  private end = TOP;

  constructor() {
    super('news');
  }

  create(): void {
    const { width: W, height: H } = this.scale;
    markNewsSeen();
    this.made = 0;
    this.end = TOP;
    this.add.rectangle(0, 0, W, H, COLOR.bg).setOrigin(0);
    this.list = this.add.container(0, 0);
    this.add.rectangle(0, 0, W, TOP - 8, COLOR.bg).setOrigin(0).setDepth(10);
    onBack(this, () => this.scene.start('title'));
    button(this, 12, 12, '◀ 처음', () => this.scene.start('title'), { w: 130, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 160, 38, '업데이트 소식', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);

    this.scroller = new Scroller(this, this.list, { top: TOP - 8, onMove: () => this.grow() });
    this.grow();
  }

  /** 소식이 백 개를 넘으므로 보이는 데까지만 만들고, 밀면 이어서 만듦 (한꺼번에 만들면 오래된 휴대폰에서 3초쯤 멈춤) */
  private grow(): void {
    const { width: W, height: H } = this.scale;
    const from = this.made;
    while (this.made < NEWS.length && this.end < this.scroller.at + H * 2) this.end = this.entry(this.made++, this.end, W);
    if (this.made > from) this.scroller.resize(this.end + 12 - H);
  }

  /** 소식 하나. 반환: 다음 소식의 y */
  private entry(k: number, y: number, W: number): number {
    const n = NEWS[k];
    const date = n.id.slice(0, 10).replace(/-/g, '.');
    const items = n.items.map((it) => text(this, 52, 0, it, 18, COLOR.ink, { wordWrap: { width: W - 92, useAdvancedWrap: true } }));
    const h = 70 + items.reduce((t, x) => t + x.height + 10, 0) + 6;
    const g = this.add.graphics();
    g.fillStyle(k === 0 ? 0x4a3214 : 0x000000, k === 0 ? 0.9 : 0.3).fillRoundedRect(14, y, W - 28, h, 14);
    g.lineStyle(k === 0 ? 3 : 1.5, k === 0 ? COLOR.goldN : COLOR.brass, k === 0 ? 1 : 0.55).strokeRoundedRect(14, y, W - 28, h, 14);
    const day = text(this, W - 32, y + 32, date, 17, COLOR.muted).setOrigin(1, 0.5);
    this.list.add([g, day, fitText(text(this, 32, y + 32, n.title, 25, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), W - 96 - day.width)]);
    if (k === 0) this.list.add(text(this, W - 32 - day.width - 14, y + 32, '새 소식', 17, '#ffffff', { fontStyle: 'bold', backgroundColor: '#b3372b', padding: { x: 9, y: 3 } }).setOrigin(1, 0.5));
    let iy = y + 64;
    for (const t of items) {
      this.list.add(text(this, 32, iy, '•', 18, COLOR.gold, { fontStyle: 'bold' }));
      this.list.add(t.setY(iy));
      iy += t.height + 10;
    }
    return y + h + 12;
  }
}
