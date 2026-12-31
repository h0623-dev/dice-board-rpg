import { GameObjects, Scene } from 'phaser';
import { NEWS, markNewsSeen } from './news';
import { COLOR, button, text } from './theme';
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
    const h = 62 + items.reduce((t, x) => t + x.height + 10, 0) + 6;
    this.list.add(this.add.rectangle(12, y, W - 24, h, k === 0 ? 0x3a2a14 : COLOR.panelDark).setOrigin(0).setStrokeStyle(k === 0 ? 2 : 1, k === 0 ? COLOR.goldN : COLOR.line));
    this.list.add(text(this, 28, y + 16, `${date}${k === 0 ? '  · 최신' : ''}`, 17, COLOR.muted, { fontStyle: 'bold' }));
    this.list.add(text(this, W - 28, y + 14, n.title, 21, COLOR.gold, { fontStyle: '900' }).setOrigin(1, 0));
    let iy = y + 56;
    for (const t of items) {
      this.list.add(text(this, 32, iy, '•', 18, COLOR.gold, { fontStyle: 'bold' }));
      this.list.add(t.setY(iy));
      iy += t.height + 10;
    }
    return y + h + 12;
  }
}
