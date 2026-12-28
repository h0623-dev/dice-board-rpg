import { Display, GameObjects, Scene } from 'phaser';
import { GUIDE_SECTIONS, ITEMS, TILE_HELP, TILE_KINDS, TILE_NAMES, plainWinChance } from '../rules';
import { assetId } from './assets';
import { COLOR, button, fitText, text, onPress } from './theme';
import { onBack } from './backKey';

type Tab = 'rules' | 'tiles' | 'cards' | 'calc';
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
  /** 전투 계산 탭 값: 공격 주사위·지력, 방어 주사위·지력 */
  private calc = { a: 3, ai: 0, d: 2, di: 0 };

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
    onBack(this, () => this.close());
    button(this, 12, 12, this.from ? '◀ 판으로' : '◀ 처음', () => this.close(), { w: 130, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 160, 38, '규칙 안내', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);
    // 배우기 [제안 2026-12-28]: 판 도중에 열었을 때는 빼고
    if (!this.from) button(this, W - 172, 12, '배우기 ▶', () => this.scene.start('title', { lesson: true }), { w: 160, h: 52, color: 0x2f8a4a, align: 'center', size: 20 }).setDepth(11);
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
      ['calc', '전투 계산'],
    ];
    const w = (this.scale.width - 24 - 24) / 4;
    tabs.forEach(([t, label], i) =>
      this.tabs.add(button(this, 12 + i * (w + 8), 80, label, () => ((this.tab = t), this.drawTabs(), this.draw()), { w, h: 52, size: 19, align: 'center', color: this.tab === t ? COLOR.button : COLOR.subtle })),
    );
  }

  private draw(keepScroll = false): void {
    const keep = this.scrollY;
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
    } else if (this.tab === 'calc') {
      y = this.drawCalc(y);
    } else {
      for (const it of ITEMS) y = this.row(y, assetId.item(it.id), it.name, `${it.summary}${it.timing === 'turn' ? '' : it.timing === 'pre-battle' ? ' (전투 전)' : ' (전투 결과 후)'}`);
    }
    this.maxScroll = Math.max(0, y + 24 - this.scale.height);
    this.setScroll(keepScroll ? keep : 0);
  }

  /** 전투 계산 [제안]: 주사위 수·지력을 바꾸면 공격 쪽이 이길 확률, 아래는 주사위 수끼리 확률표 */
  private drawCalc(y: number): number {
    const W = this.scale.width;
    const c = this.calc;
    const add = <T extends GameObjects.GameObject>(o: T): T => (this.list.add(o), o);
    // 반올림해서 100%·0%가 되지만 확실하지는 않은 값은 >99%·<1%
    const pct = (v: number) => (v > 0.995 && v < 1 ? '>99%' : v > 0 && v < 0.005 ? '<1%' : `${Math.round(v * 100)}%`);
    add(text(this, 20, y, '공격 쪽 최종값(주사위 합 + 지력)이 방어 쪽보다 크면 공격 쪽이 이깁니다. 같으면 다시 굴립니다.', 17, COLOR.muted, { wordWrap: { width: W - 40 } }));
    y += 64;
    const rows: [string, keyof typeof c, number, number][] = [
      ['공격 주사위', 'a', 1, 6],
      ['공격 쪽 지력', 'ai', 0, 6],
      ['방어 주사위', 'd', 1, 6],
      ['방어 쪽 지력', 'di', 0, 6],
    ];
    for (const [label, key, min, max] of rows) {
      add(this.add.rectangle(16, y, W - 32, 60, COLOR.panelDark).setOrigin(0).setStrokeStyle(1, COLOR.line));
      add(text(this, 32, y + 30, label, 20, key === 'a' || key === 'ai' ? '#ffb0a0' : '#a8d0ff', { fontStyle: 'bold' }).setOrigin(0, 0.5));
      const set = (v: number) => {
        c[key] = Math.max(min, Math.min(max, v));
        this.draw(true);
      };
      add(button(this, W - 236, y + 6, '−', () => set(c[key] - 1), { w: 64, h: 48, size: 24, align: 'center', color: COLOR.subtle, disabled: c[key] <= min }));
      add(text(this, W - 136, y + 30, `${c[key]}`, 26, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
      add(button(this, W - 100, y + 6, '+', () => set(c[key] + 1), { w: 64, h: 48, size: 24, align: 'center', color: COLOR.subtle, disabled: c[key] >= max }));
      y += 68;
    }
    // 결과
    const p = plainWinChance(c.a, c.ai, c.d, c.di);
    y += 8;
    add(text(this, W / 2, y + 20, `공격 쪽이 이길 확률 ${pct(p)}`, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    y += 50;
    add(this.add.rectangle(32, y, W - 64, 22, 0x3a6fd0).setOrigin(0));
    add(this.add.rectangle(32, y, (W - 64) * p, 22, 0xd04a3a).setOrigin(0));
    y += 30;
    add(text(this, 32, y, `공격 ${pct(p)}`, 17, '#ffb0a0'));
    add(text(this, W - 32, y, `방어 ${pct(1 - p)}`, 17, '#a8d0ff').setOrigin(1, 0));
    y += 46;
    // 확률표: 줄 = 공격 주사위, 칸 = 방어 주사위 (지금 지력 그대로)
    add(text(this, 20, y, `확률표 (지력 공격 ${c.ai} · 방어 ${c.di}) · 칸을 누르면 그 값으로`, 19, COLOR.muted, { fontStyle: 'bold' }));
    y += 36;
    const cell = Math.floor((W - 40 - 96) / 6);
    const x0 = 20 + 96;
    add(text(this, 20, y + 20, '공격↓ 방어→', 16, COLOR.muted).setOrigin(0, 0.5));
    for (let d = 1; d <= 6; d++) add(text(this, x0 + (d - 0.5) * cell, y + 20, `${d}개`, 18, '#a8d0ff', { fontStyle: 'bold' }).setOrigin(0.5));
    y += 40;
    for (let a = 1; a <= 6; a++) {
      add(text(this, 20 + 48, y + 26, `${a}개`, 18, '#ffb0a0', { fontStyle: 'bold' }).setOrigin(0.5));
      for (let d = 1; d <= 6; d++) {
        const v = plainWinChance(a, c.ai, d, c.di);
        // 높을수록 빨강(공격), 낮을수록 파랑(방어)
        const col = Display.Color.Interpolate.ColorWithColor(new Display.Color(58, 111, 208), new Display.Color(208, 74, 58), 100, Math.round(v * 100));
        const fill = Display.Color.GetColor(col.r, col.g, col.b);
        const box = add(this.add.rectangle(x0 + (d - 1) * cell + 2, y + 2, cell - 4, 48, fill, 0.85).setOrigin(0));
        if (a === c.a && d === c.d) box.setStrokeStyle(4, COLOR.goldN);
        onPress(box.setInteractive({ useHandCursor: true }), () => {
          if (this.drag && Math.abs(this.drag.start - this.scrollY) > 10) return;
          c.a = a;
          c.d = d;
          this.draw(true);
        });
        add(text(this, x0 + (d - 0.5) * cell, y + 26, pct(v), 18, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      }
      y += 52;
    }
    y += 12;
    const note = add(text(this, 20, y, '속성·전투 카드·어빌리티는 빼고 셉니다. 판에서 공격할 상대를 고를 때 단추에 나오는 (N%)는 속성까지 넣어 셉니다.', 17, COLOR.muted, { wordWrap: { width: W - 40 } }));
    return y + note.height + 20;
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
