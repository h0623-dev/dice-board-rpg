import { GameObjects, Scene } from 'phaser';
import { ATTRIBUTE_NAMES, CHESSMEN, chessman, type Attribute, type ChessmanDef } from '../rules';
import { onBack } from './backKey';
import { CARD_RATIO, bigCard } from './bigCard';
import { CardDetail } from './cardDetail';
import { ATTRS, SORTS, filterCards, type FoundCard } from './cardFilter';
import { CardGrid, GRID } from './cardGrid';
import { TIER_NAMES } from './chessmanInfo';
import { findBar, findChessmen, foundNote, type FindBar } from './findBar';
import { loadSave } from './save';
import { ATTR_COLORS, COLOR, button, fitText, mix, onPress, text } from './theme';

type Tier = ChessmanDef['tier'];
const TIERS: (Tier | null)[] = [null, 'basic', 'normal', 'hero', 'monster'];
const ONLY = ['모두', '가진 카드', '★ 찜'] as const;

export interface CardView {
  tier: Tier | null;
  attr: Attribute | null;
  /** 0 모두 · 1 가진 카드 · 2 찜 */
  only: number;
  sort: number;
}

/** 거르기에 맞는 체스맨 (찾는 말이 있으면 등급은 보지 않음) */
export function sift(list: readonly ChessmanDef[], v: CardView, find: string, cards: Readonly<Record<string, number>>, wish: readonly string[]): FoundCard[] {
  const kept = list.filter((c) => (find || v.tier === null || c.tier === v.tier) && (v.only !== 1 || (cards[c.id] ?? 0) > 0) && (v.only !== 2 || wish.includes(c.id)));
  return findChessmen(filterCards(kept, v.attr, v.sort), find);
}

/** 카드 아래 한 줄이 들어가는 높이 */
const FOOT = 38;
export const CELL_H = Math.round(GRID.cardW * CARD_RATIO) + FOOT;

/**
 * 카드 목록 화면의 바탕 [제안 2026-12-31]: 도감과 불씨 보관소가 함께 씀.
 * 머리 줄은 속성 보석 여섯 개와 「찾기」 「거르기」뿐이고, 둘은 눌렀을 때만 한 줄이 더 열림. 카드를 누르면 상세 장면
 */
export abstract class CardListScene extends Scene {
  protected view: CardView = { tier: null, attr: null, only: 0, sort: 0 };
  protected grid!: CardGrid;
  protected detail: CardDetail | null = null;
  private open: 'find' | 'sift' | null = null;
  private find = '';
  private head!: GameObjects.Container;
  private bar: FindBar | null = null;
  private found: FoundCard[] = [];

  /** 화면마다 다른 것 */
  protected abstract readonly look: { title: string; back: string; art: string; viewKey: string };
  protected abstract source(): ChessmanDef[];
  /** 카드 아래 한 줄 */
  protected abstract foot(c: ChessmanDef, x: number, y: number, w: number): GameObjects.GameObject[];
  /** 머리 줄 오른쪽 위 */
  protected abstract corner(put: (o: GameObjects.GameObject) => void): void;
  protected leave(): void {
    this.scene.start('title');
  }
  protected dims(c: ChessmanDef): boolean {
    return !(loadSave().cards[c.id] > 0);
  }
  /** 거르기 줄에 더할 단추 */
  protected extra(): [string, () => void] | null {
    return null;
  }
  /** 목록 맨 위에 먼저 놓는 것 */
  protected lead(): { h: number; draw: (box: GameObjects.Container) => void } | null {
    return null;
  }
  /** 카드를 눌렀을 때 (기본 = 상세) */
  protected pick(c: ChessmanDef): void {
    this.openDetail(c.id);
  }
  protected compare?(c: ChessmanDef): void;

  protected build(): void {
    const { width: W, height: H } = this.scale;
    this.detail = null;
    this.bar = null;
    this.open = null;
    this.find = '';
    this.view = { ...this.view, ...(this.registry.get(this.look.viewKey) as CardView | undefined) };
    this.add.rectangle(0, 0, W, H, COLOR.bg).setOrigin(0);
    if (this.textures.exists(this.look.art)) {
      const img = this.add.image(W / 2, H / 2, this.look.art);
      img.setScale(Math.max(W / img.width, H / img.height)).setTint(0x8a7f86);
    }
    this.grid = new CardGrid(this, this.top(), () => this.covered());
    this.head = this.add.container(0, 0).setDepth(10);
    onBack(this, () => (this.detail ? this.detail.close() : this.leave()));
    this.drawHead();
    this.drawGrid();
  }

  protected covered(): boolean {
    return !!this.detail;
  }

  private top(): number {
    return this.open ? 226 : 164;
  }

  private keep(): void {
    this.registry.set(this.look.viewKey, { ...this.view });
    this.drawHead();
    this.drawGrid();
  }

  private toggle(which: 'find' | 'sift'): void {
    this.open = this.open === which ? null : which;
    if (this.open !== 'find') this.find = '';
    this.grid.setTop(this.top());
    this.drawHead();
    this.drawGrid();
  }

  protected drawHead(): void {
    const W = this.scale.width;
    const h = this.head;
    const typing = this.open === 'find' ? this.bar : null;
    if (typing) h.remove(typing.box);
    h.removeAll(true);
    if (!typing) this.bar = null;
    const top = this.top();
    h.add(this.add.rectangle(0, 0, W, top - 6, 0x1a0f0a, 0.97).setOrigin(0).setInteractive());
    h.add(this.add.rectangle(0, top - 9, W, 3, COLOR.brass).setOrigin(0));
    h.add(button(this, 12, 14, this.look.back, () => this.leave(), { w: 112, h: 54, color: COLOR.subtle, align: 'center', size: 19 }));
    h.add(text(this, 140, 41, this.look.title, 32, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    this.corner((o) => h.add(o));
    // 속성 보석: 누르면 그 속성만, 한 번 더 누르면 모두
    ATTRS.forEach((a, i) => {
      const x = 44 + i * 74;
      const on = this.view.attr === a;
      const color = a ? ATTR_COLORS[a] : 0xc9a24a;
      const g = this.add.graphics();
      g.fillStyle(on ? COLOR.goldN : 0x3a2a20, 1).fillCircle(x, 118, 32).fillStyle(mix(color, 0x000000, on ? 0.25 : 0.55), 1).fillCircle(x, 118, 28).fillStyle(mix(color, 0x000000, on ? 0 : 0.35), 1).fillCircle(x, 114, 22);
      h.add(g);
      const icon = a && a !== 'none' ? `tile-icon-attr-${a}` : '';
      if (this.textures.exists(icon)) h.add(this.add.image(x, 118, icon).setDisplaySize(50, 50).setAlpha(on ? 1 : 0.65));
      else h.add(text(this, x, 118, a ? ATTRIBUTE_NAMES[a] : '모두', 18, '#ffffff', { fontStyle: '900', stroke: '#160a08', strokeThickness: 4 }).setOrigin(0.5));
      h.add(onPress(this.add.circle(x, 118, 36, 0x000000, 0).setInteractive({ useHandCursor: true }), () => !this.covered() && ((this.view.attr = on ? null : a), this.keep())));
    });
    const sifted = this.view.tier !== null || this.view.only > 0 || this.view.sort > 0;
    h.add(button(this, W - 246, 90, '찾기', () => this.toggle('find'), { w: 112, h: 56, size: 20, align: 'center', color: this.open === 'find' ? 0x8a5a18 : COLOR.subtle }));
    h.add(button(this, W - 126, 90, sifted ? '거르기 ●' : '거르기', () => this.toggle('sift'), { w: 114, h: 56, size: 20, align: 'center', color: this.open === 'sift' ? 0x8a5a18 : COLOR.subtle }));
    if (this.open === 'sift') {
      const v = this.view;
      const more = this.extra();
      const cells: [string, boolean, () => void][] = [
        [`${v.tier ? TIER_NAMES[v.tier] : '모든 등급'} ▶`, v.tier !== null, () => (v.tier = TIERS[(TIERS.indexOf(v.tier) + 1) % TIERS.length])],
        [`${ONLY[v.only]} ▶`, v.only > 0, () => (v.only = (v.only + 1) % ONLY.length)],
        [`${v.sort ? `${SORTS[v.sort].name} 높은 순` : '기본 차례'} ▶`, v.sort > 0, () => (v.sort = (v.sort + 1) % SORTS.length)],
      ];
      const n = cells.length + (more ? 1 : 0);
      const w = (W - 24 - (n - 1) * 8) / n;
      cells.forEach(([label, on, fn], i) => h.add(button(this, 12 + i * (w + 8), 158, label, () => (fn(), this.keep()), { w, h: 52, size: 18, align: 'center', color: on ? 0x8a5a18 : COLOR.subtle })));
      if (more) h.add(button(this, 12 + 3 * (w + 8), 158, more[0], more[1], { w, h: 52, size: 18, align: 'center', color: 0x1f5a6a }));
    }
    if (this.open === 'find') {
      this.bar ??= findBar(this, 12, 158, W - 24, { covered: () => this.covered(), onChange: (q) => ((this.find = q), this.drawGrid()) });
      h.add(this.bar.box);
    }
  }

  protected drawGrid(keep = false): void {
    const save = loadSave();
    this.found = sift(this.source(), this.view, this.find, save.cards, save.wish ?? []);
    this.bar?.setCount(this.found.length);
    const lead = this.find || this.view.only || this.view.attr || this.view.tier ? null : this.lead();
    const cardH = Math.round(GRID.cardW * CARD_RATIO);
    this.grid.fill(
      this.found.length,
      CELL_H,
      (i, x, y) => {
        const f = this.found[i];
        const note = foundNote(f);
        const under = note ? [fitText(text(this, x + GRID.cardW / 2, y + cardH + 20, note, 17, '#8fd3ff', { fontStyle: 'bold', stroke: '#160a08', strokeThickness: 4 }).setOrigin(0.5), GRID.cardW)] : this.foot(f.c, x, y + cardH, GRID.cardW);
        return [bigCard(this, f.c.id, x + GRID.cardW / 2, y + cardH / 2, GRID.cardW, { dim: this.dims(f.c) }), ...under, this.grid.hit(x, y, GRID.cardW, CELL_H, () => this.pick(f.c))];
      },
      { lead: lead ? lead.h + 16 : 12, drawLead: lead ? (box) => lead.draw(box) : undefined, keep },
    );
    if (!this.found.length) {
      const what = this.find ? `「${this.find}」에 맞는 카드가 없어요` : this.view.only === 2 ? '찜한 카드가 없어요. 카드를 열어 「찜하기」를 눌러 보세요' : '조건에 맞는 카드가 없어요';
      this.grid.box.add(fitText(text(this, this.scale.width / 2, 70, what, 21, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5), this.scale.width - 40));
    }
  }

  /** 상세 장면을 엶. 목록에 없는 체스맨이면 그 한 명만 */
  protected openDetail(id: string): void {
    const ids = this.found.map((f) => f.c.id);
    const at = ids.indexOf(id);
    this.detail = new CardDetail(this, {
      ids: at < 0 ? [chessman(id).id] : ids,
      at: Math.max(0, at),
      onChange: () => (this.drawHead(), this.drawGrid(true)),
      onClose: () => (this.detail = null),
      ...(this.compare ? { onCompare: (c: ChessmanDef) => this.compare!(c) } : {}),
    });
  }

  protected total(): number {
    return CHESSMEN.length;
  }
}
