import { Display, GameObjects, Scene } from 'phaser';
import { GUIDE_SECTIONS, plainWinChance } from '../rules';
import { findBar, type FindBar } from './findBar';
import { guideArt } from './guideArt';
import { ABILITY_ENTRIES, CARD_ENTRIES, GUIDE_KIND_NAMES, TILE_ENTRIES, searchGuide, whoText, type GuideEntry } from './guideSearch';
import { chessmanFace } from './portrait';
import { COLOR, button, fitText, text, onPress } from './theme';
import { onBack } from './backKey';

type Tab = 'rules' | 'tiles' | 'cards' | 'abilities' | 'calc';
const TOP = 210;

export interface GuideData {
  /** 판이나 퀴즈 도중에 열었으면 그 장면 이름 (닫으면 그 장면으로 돌아감) */
  from?: string;
  /** 열면서 찾을 말 */
  query?: string;
}

/** 규칙 안내: 규칙 요약 · 칸 · 아이템 카드 · 어빌리티 · 전투 계산과 찾기. 위아래로 밀어 봄 */
export class GuideScene extends Scene {
  private tab: Tab = 'rules';
  private list!: GameObjects.Container;
  private tabs!: GameObjects.Container;
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number } | null = null;
  private from: string | undefined;
  private query = '';
  /** 펼친 규칙 장 */
  private opened: number | null = null;
  private bar!: FindBar;
  /** 전투 계산 탭 값: 공격 주사위·지력, 방어 주사위·지력 */
  private calc = { a: 3, ai: 0, d: 2, di: 0 };

  constructor() {
    super('guide');
  }

  init(data: GuideData): void {
    this.from = data?.from;
    this.query = data?.query ?? '';
    this.opened = null;
  }

  create(): void {
    const W = this.scale.width;
    // 판 위에 띄웠을 때 뒤가 비치지 않게 바탕을 칠함
    this.add.rectangle(0, 0, W, this.scale.height, COLOR.bg).setOrigin(0).setInteractive();
    this.list = this.add.container(0, 0);
    this.add.rectangle(0, 0, W, TOP - 8, COLOR.bg).setOrigin(0).setDepth(10);
    onBack(this, () => this.close());
    button(this, 12, 12, this.from === 'quiz' ? '◀ 퀴즈로' : this.from ? '◀ 판으로' : '◀ 처음', () => this.close(), { w: 130, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 160, 38, '규칙 안내', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);
    // 배우기 [제안 2026-12-28]: 판 도중에 열었을 때는 빼고
    if (!this.from) button(this, W - 172, 12, '배우기 ▶', () => this.scene.start('title', { lesson: true }), { w: 160, h: 52, color: 0x2f8a4a, align: 'center', size: 20 }).setDepth(11);
    // 규칙 퀴즈 [제안 2026-12-29]
    if (!this.from) button(this, W - 328, 12, '퀴즈 ▶', () => this.scene.start('quiz'), { w: 148, h: 52, color: 0x2f6fd6, align: 'center', size: 20 }).setDepth(11);
    this.tabs = this.add.container(0, 0).setDepth(11);
    // 찾기 [제안 2026-12-29]: 적는 동안은 고른 갈래 대신 찾은 것을 보여 줌
    this.bar = findBar(this, 12, 142, W - 24, { value: this.query, placeholder: '감옥 · 연막 · 지력 · 첫소리(ㄱㅇ)', label: '규칙 찾기', unit: '개', onChange: () => (this.drawTabs(), this.draw()) });
    this.bar.box.setDepth(11);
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
      ['tiles', `칸 ${TILE_ENTRIES.length}`],
      ['cards', `카드 ${CARD_ENTRIES.length}`],
      ['abilities', '어빌리티'],
      ['calc', '전투 계산'],
    ];
    const w = (this.scale.width - 24 - 32) / 5;
    const finding = this.bar.text() !== '';
    tabs.forEach(([t, label], i) =>
      this.tabs.add(button(this, 12 + i * (w + 8), 80, label, () => ((this.tab = t), this.bar.clear(), this.drawTabs(), this.draw()), { w, h: 52, size: 19, align: 'center', color: this.tab === t && !finding ? COLOR.button : COLOR.subtle })),
    );
  }

  private draw(keepScroll = false): void {
    const keep = this.scrollY;
    this.list.removeAll(true);
    const W = this.scale.width;
    let y = TOP;
    const query = this.bar.text();
    const found = searchGuide(query);
    this.bar.setCount(found.length);
    if (query) {
      if (!found.length) this.list.add(text(this, W / 2, y + 60, `「${query}」을(를) 찾지 못했어요\n「감옥」, 「연막」, 「지력」처럼 짧게 적어 보세요`, 20, COLOR.muted, { align: 'center', lineSpacing: 10, wordWrap: { width: W - 60, useAdvancedWrap: true } }).setOrigin(0.5, 0));
      for (const e of found) y = this.row(y, e, true);
    } else if (this.tab === 'rules') {
      GUIDE_SECTIONS.forEach((_, i) => (y = this.chapter(y, i)));
    } else if (this.tab === 'tiles') {
      for (const e of TILE_ENTRIES) y = this.row(y, e);
    } else if (this.tab === 'abilities') {
      for (const e of ABILITY_ENTRIES) y = this.row(y, e);
    } else if (this.tab === 'calc') {
      y = this.drawCalc(y);
    } else {
      for (const e of CARD_ENTRIES) y = this.row(y, e);
    }
    this.maxScroll = Math.max(0, y + 24 - this.scale.height);
    this.setScroll(keepScroll ? keep : 0);
  }

  /** 규칙 한 장 [제안 2026-12-31]: 왼쪽 그림, 오른쪽 제목과 한 줄. 누르면 아래로 펼쳐짐 (한 번에 한 장만) */
  private chapter(y: number, i: number): number {
    const W = this.scale.width;
    const sec = GUIDE_SECTIONS[i];
    const open = this.opened === i;
    const [artW, artH] = [264, 168];
    const put = <T extends GameObjects.GameObject>(o: T): T => (this.list.add(o), o);
    const box = put(this.add.rectangle(16, y, W - 32, artH, open ? 0x3a2817 : 0x2a1c12).setOrigin(0));
    guideArt(this, i, 16, y, artW, artH).forEach(put);
    const tx = 16 + artW + 22;
    put(text(this, tx, y + 50, `${i + 1}. ${sec.title}`, 32, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    put(text(this, tx, y + 82, sec.brief, 21, COLOR.ink, { fontStyle: 'bold', wordWrap: { width: W - tx - 30, useAdvancedWrap: true }, lineSpacing: 4 }));
    put(text(this, W - 34, y + artH - 20, open ? '접기 ▴' : '자세히 ▾', 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    let h = artH;
    if (open) {
      const start = y + artH + 16;
      let ly = start;
      const lines = sec.lines.map((l) => {
        const t = text(this, 40, ly, l.trim(), 20, COLOR.ink, { wordWrap: { width: W - 84, useAdvancedWrap: true }, lineSpacing: 5 });
        ly += t.height + 13;
        return t;
      });
      h = ly - y + 4;
      put(this.add.rectangle(16, y + artH, W - 32, h - artH, 0x1c120b).setOrigin(0));
      lines.forEach(put);
    }
    put(this.add.rectangle(16, y, W - 32, h).setOrigin(0).setStrokeStyle(open ? 3 : 2, open ? COLOR.goldN : COLOR.brass));
    onPress(box.setInteractive({ useHandCursor: true }), () => {
      if (this.drag && Math.abs(this.drag.start - this.scrollY) > 10) return;
      this.opened = open ? null : i;
      this.draw(true);
    });
    return y + h + 14;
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

  /** 그림(칸·카드) 또는 쓰는 체스맨 얼굴 + 이름 + 설명. 찾은 것이면 오른쪽 위에 갈래 이름 */
  private row(y: number, e: GuideEntry, tag = false): number {
    const W = this.scale.width;
    const x = e.kind === 'rule' ? 32 : 112;
    const desc = text(this, x, y + 44, e.help, e.kind === 'rule' ? 18 : 17, e.kind === 'rule' ? COLOR.ink : COLOR.muted, { wordWrap: { width: W - x - 28 }, lineSpacing: 4 });
    const who = e.who ? text(this, x, y + 50 + desc.height, whoText(e.who), 17, '#8fd3ff', { wordWrap: { width: W - x - 28 } }) : null;
    const h = Math.max(92, 62 + desc.height + (who ? who.height + 6 : 0));
    this.list.add(this.add.rectangle(16, y, W - 32, h - 8, COLOR.panelDark).setOrigin(0).setStrokeStyle(1, COLOR.line));
    if (e.image && this.textures.exists(e.image)) {
      const img = this.add.image(60, y + (h - 8) / 2, e.image);
      img.setScale(Math.min(72 / img.width, 72 / img.height));
      this.list.add(img);
    } else if (e.who) this.list.add(chessmanFace(this, e.who[0].id, 28, y + (h - 8) / 2 - 32, 64, COLOR.line));
    else if (e.kind !== 'rule') this.list.add(this.add.rectangle(60, y + (h - 8) / 2, 64, 64, 0x000000, 0.25));
    this.list.add(fitText(text(this, x, y + 22, e.name, 20, e.kind === 'rule' ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - x - 28 - (tag ? 90 : 0)));
    if (tag) this.list.add(text(this, W - 30, y + 22, GUIDE_KIND_NAMES[e.kind], 16, COLOR.gold, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    this.list.add(who ? [desc, who] : desc);
    return y + h;
  }
}
