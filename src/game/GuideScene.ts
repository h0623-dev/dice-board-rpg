import { GameObjects, Scene } from 'phaser';
import { GUIDE_SECTIONS, ITEMS, TILE_HELP, TILE_KINDS, TILE_NAMES } from '../rules';
import { assetId } from './assets';
import { COLOR, button, fitText, text } from './theme';

type Tab = 'rules' | 'tiles' | 'cards';
const TOP = 150;

export interface GuideData {
  /** 판 도중에 열었으면 그 장면 이름 (닫으면 그 장면으로 돌아감) */
  from?: string;
}

/** 규칙 안내: 규칙 요약 · 칸 25종 · 아이템 카드 21종. 위아래로 밀어 봄 */
export class GuideScene extends Scene {
  private tab: Tab = 'rules';
  private list!: GameObjects.Container;
  private tabs!: GameObjects.Container;
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number } | null = null;
  private from: string | undefined;

  constructor() {
    super('guide');
  }

  init(data: GuideData): void {
    this.from = data?.from;
  }

  create(): void {
    const W = this.scale.width;
    // 판 위에 띄웠을 때 뒤가 비치지 않게 바탕을 칠함
    this.add.rectangle(0, 0, W, this.scale.height, COLOR.bg).setOrigin(0).setInteractive();
    this.list = this.add.container(0, 0);
    this.add.rectangle(0, 0, W, TOP - 8, COLOR.bg).setOrigin(0).setDepth(10);
    button(this, 12, 12, this.from ? '◀ 판으로' : '◀ 처음', () => this.close(), { w: 130, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 160, 38, '규칙 안내', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);
    this.tabs = this.add.container(0, 0).setDepth(11);
    this.drawTabs();
    this.draw();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => p.y > TOP && (this.drag = { y: p.y, start: this.scrollY }));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.drag && p.isDown && this.setScroll(this.drag.start - (p.y - this.drag.y)));
    this.input.on('pointerup', () => (this.drag = null));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.setScroll(this.scrollY + dy));
  }

  private close(): void {
    if (this.from) {
      this.scene.resume(this.from);
      this.scene.stop();
    } else this.scene.start('title');
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.list.setY(-this.scrollY);
  }

  private drawTabs(): void {
    this.tabs.removeAll(true);
    const tabs: [Tab, string][] = [
      ['rules', '규칙'],
      ['tiles', `칸 ${TILE_KINDS.length}`],
      ['cards', `카드 ${ITEMS.length}`],
    ];
    const w = (this.scale.width - 24 - 16) / 3;
    tabs.forEach(([t, label], i) =>
      this.tabs.add(button(this, 12 + i * (w + 8), 80, label, () => ((this.tab = t), this.drawTabs(), this.draw()), { w, h: 52, size: 19, align: 'center', color: this.tab === t ? COLOR.button : COLOR.subtle })),
    );
  }

  private draw(): void {
    this.list.removeAll(true);
    const W = this.scale.width;
    let y = TOP;
    if (this.tab === 'rules') {
      for (const sec of GUIDE_SECTIONS) {
        this.list.add(text(this, 20, y, sec.title, 22, COLOR.gold, { fontStyle: 'bold' }));
        y += 38;
        for (const l of sec.lines) {
          const t = text(this, 28, y, l, 18, COLOR.ink, { wordWrap: { width: W - 56 } });
          this.list.add(t);
          y += t.height + 8;
        }
        y += 16;
      }
    } else if (this.tab === 'tiles') {
      for (const k of TILE_KINDS) y = this.row(y, assetId.tile(k), TILE_NAMES[k], TILE_HELP[k]);
    } else {
      for (const it of ITEMS) y = this.row(y, assetId.item(it.id), it.name, `${it.summary}${it.timing === 'turn' ? '' : it.timing === 'pre-battle' ? ' (전투 전)' : ' (전투 결과 후)'}`);
    }
    this.maxScroll = Math.max(0, y + 24 - this.scale.height);
    this.setScroll(0);
  }

  /** 그림 + 이름 + 설명 한 줄 (그림이 없으면 빈 네모) */
  private row(y: number, key: string, name: string, help: string): number {
    const W = this.scale.width;
    const desc = text(this, 112, y + 44, help, 17, COLOR.muted, { wordWrap: { width: W - 140 } });
    const h = Math.max(92, 52 + desc.height);
    this.list.add(this.add.rectangle(16, y, W - 32, h - 8, COLOR.panelDark).setOrigin(0).setStrokeStyle(1, COLOR.line));
    if (this.textures.exists(key)) {
      const img = this.add.image(60, y + (h - 8) / 2, key);
      img.setScale(Math.min(72 / img.width, 72 / img.height));
      this.list.add(img);
    } else this.list.add(this.add.rectangle(60, y + (h - 8) / 2, 64, 64, 0x000000, 0.25));
    this.list.add(fitText(text(this, 112, y + 22, name, 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 140));
    this.list.add(desc);
    return y + h;
  }
}
