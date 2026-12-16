import { GameObjects, Scene } from 'phaser';
import { ATTRIBUTE_NAMES, CHESSMEN, MAX_COPIES, type Attribute, type ChessmanDef } from '../rules';
import { assetId } from './assets';
import { loadSave } from './save';
import { TIER_NAMES, abilityText, costOf, moveDiceText, rankLabel } from './chessmanInfo';
import { chessmanPortrait } from './portrait';
import { ATTR_COLORS, COLOR, button, fitText, text } from './theme';

type Filter = 'all' | ChessmanDef['tier'];

/** 세로 화면: 3열, 손가락으로 위아래로 밀어 봄 */
const COLS = 3;
const CARD_W = 222;
const CARD_H = 250;
const GAP = 12;
const TOP = 204;

/** 속성 거르기 순서 (null = 모두) [제안] */
const ATTRS: (Attribute | null)[] = [null, 'sword', 'cup', 'wand', 'disk', 'none'];
/** 정렬 [제안] */
const SORTS = [
  { name: '기본', key: (_c: ChessmanDef) => 0 },
  { name: '소환수치', key: (c: ChessmanDef) => costOf(c) },
  { name: '공격', key: (c: ChessmanDef) => c.attack },
  { name: '방어', key: (c: ChessmanDef) => c.defense },
  { name: '지력', key: (c: ChessmanDef) => c.intellect },
  { name: '이동', key: (c: ChessmanDef) => c.move },
] as const;
/** 도감 거르기를 다른 화면에 다녀와도 기억 */
const VIEW_KEY = 'collection-view';

/** 체스맨 도감: 79종 카드 목록 → 누르면 상세 (그림이 없으면 플레이스홀더) */
export class CollectionScene extends Scene {
  private filter: Filter = 'all';
  private attr: Attribute | null = null;
  private ownedOnly = false;
  private sort = 0;
  private grid!: GameObjects.Container;
  private tabs!: GameObjects.Container;
  private detail: GameObjects.Container | null = null;
  /** 목록 위아래 밀기 */
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number; moved: boolean } | null = null;

  constructor() {
    super('collection');
  }

  create(): void {
    this.detail = null;
    this.scrollY = 0;
    const view = this.registry.get(VIEW_KEY) as { filter: Filter; attr: Attribute | null; ownedOnly: boolean; sort: number } | undefined;
    if (view) Object.assign(this, view);
    this.grid = this.add.container(0, 0);
    // 머리 줄은 목록 위에 덮어 (밀어 올린 카드가 비쳐 보이지 않게)
    this.add.rectangle(0, 0, this.scale.width, TOP - 8, COLOR.bg).setOrigin(0).setDepth(10);
    button(this, 12, 12, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 138, 38, `불씨 명부 ${CHESSMEN.length}명`, 28, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5).setDepth(11);
    button(this, this.scale.width - 162, 12, '불씨 보관소', () => this.scene.start('shop', { back: 'collection' }), { w: 150, h: 52, size: 19, align: 'center', color: 0x6a4a18 }).setDepth(11);
    this.tabs = this.add.container(0, 0).setDepth(11);
    this.drawTabs();
    this.drawGrid();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.detail && p.y > TOP - 8) this.drag = { y: p.y, start: this.scrollY, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      if (!this.drag.moved && Math.abs(p.y - this.drag.y) < 10) return;
      this.drag.moved = true;
      this.setScroll(this.drag.start - (p.y - this.drag.y));
    });
    this.input.on('pointerup', () => this.time.delayedCall(0, () => (this.drag = null)));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => !this.detail && this.setScroll(this.scrollY + dy));
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.grid.setY(-this.scrollY);
  }

  private drawTabs(): void {
    this.tabs.removeAll(true);
    const tabs: [Filter, string][] = [
      ['all', '전체'],
      ['basic', TIER_NAMES.basic],
      ['normal', TIER_NAMES.normal],
      ['hero', TIER_NAMES.hero],
      ['monster', TIER_NAMES.monster],
    ];
    const redraw = () => {
      this.registry.set(VIEW_KEY, { filter: this.filter, attr: this.attr, ownedOnly: this.ownedOnly, sort: this.sort });
      this.drawTabs();
      this.drawGrid();
    };
    // 둘째 줄: 속성 · 가진 것만 · 정렬 [제안]
    const W = this.scale.width;
    const bw = Math.floor((W - 24 - 16) / 3);
    const attrLabel = this.attr === null ? '속성 · 모두' : `속성 · ${ATTRIBUTE_NAMES[this.attr]}`;
    this.tabs.add(button(this, 12, 136, `${attrLabel} ▶`, () => ((this.attr = ATTRS[(ATTRS.indexOf(this.attr) + 1) % ATTRS.length]), redraw()), { w: bw, h: 52, size: 18, align: 'center', color: this.attr === null ? COLOR.subtle : 0x6a4a18 }));
    this.tabs.add(button(this, 20 + bw, 136, this.ownedOnly ? '✔ 가진 것만' : '가진 것만', () => ((this.ownedOnly = !this.ownedOnly), redraw()), { w: bw, h: 52, size: 18, align: 'center', color: this.ownedOnly ? 0x6a4a18 : COLOR.subtle }));
    this.tabs.add(button(this, 28 + bw * 2, 136, `정렬 · ${SORTS[this.sort].name} ▶`, () => ((this.sort = (this.sort + 1) % SORTS.length), redraw()), { w: bw, h: 52, size: 18, align: 'center', color: this.sort === 0 ? COLOR.subtle : 0x6a4a18 }));
    tabs.forEach(([f, label], i) => {
      const count = f === 'all' ? CHESSMEN.length : CHESSMEN.filter((c) => c.tier === f).length;
      this.tabs.add(
        button(this, 12 + i * 140, 76, `${label} ${count}`, () => ((this.filter = f), redraw()), {
          w: 132,
          h: 52,
          size: 18,
          align: 'center',
          color: this.filter === f ? COLOR.button : COLOR.subtle,
        }),
      );
    });
  }

  private drawGrid(): void {
    this.grid.removeAll(true);
    const cards = loadSave().cards;
    const sortKey = SORTS[this.sort].key;
    const list = CHESSMEN.filter((c) => (this.filter === 'all' || c.tier === this.filter) && (this.attr === null || c.attribute === this.attr) && (!this.ownedOnly || (cards[c.id] ?? 0) > 0))
      .map((c, i) => ({ c, i }))
      .sort((a, b) => sortKey(b.c) - sortKey(a.c) || a.i - b.i)
      .map((x) => x.c);
    if (!list.length) this.grid.add(text(this, this.scale.width / 2, TOP + 60, this.ownedOnly ? '조건에 맞는 가진 카드가 없어요' : '조건에 맞는 체스맨이 없어요', 20, COLOR.muted).setOrigin(0.5));
    const left = (this.scale.width - (COLS * CARD_W + (COLS - 1) * GAP)) / 2;
    list.forEach((c, i) => {
      const x = left + (i % COLS) * (CARD_W + GAP);
      const y = TOP + Math.floor(i / COLS) * (CARD_H + GAP);
      this.grid.add(this.card(c, x, y, cards[c.id] ?? 0));
    });
    const rows = Math.ceil(list.length / COLS);
    this.maxScroll = Math.max(0, TOP + rows * (CARD_H + GAP) + 24 - this.scale.height);
    this.setScroll(0);
  }

  private card(c: ChessmanDef, x: number, y: number, have: number): GameObjects.Container {
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, CARD_W, CARD_H, COLOR.panelDark).setOrigin(0)];
    parts.push(...chessmanPortrait(this, c.id, 0, 0, CARD_W, 170));
    if (c.tier === 'hero') parts.push(this.add.rectangle(0, 0, CARD_W, 170).setOrigin(0).setStrokeStyle(3, COLOR.goldN));
    parts.push(this.add.rectangle(CARD_W - 8, 8, 56, 24, ATTR_COLORS[c.attribute]).setOrigin(1, 0).setStrokeStyle(1, COLOR.outline));
    parts.push(text(this, CARD_W - 36, 20, ATTRIBUTE_NAMES[c.attribute], 14, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    // 가진 장 수 (불씨 보관소와 같은 모양)
    if (have > 0) parts.push(text(this, 8, 8, `${have}/${MAX_COPIES}`, 18, '#ffffff', { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }));
    parts.push(fitText(text(this, 10, 178, c.name, 19, COLOR.ink, { fontStyle: 'bold' }), CARD_W - 20));
    parts.push(fitText(text(this, 10, 210, `${rankLabel(c)} · 이${c.move} 공${c.attack} 방${c.defense} 지${c.intellect}`, 15, COLOR.muted), CARD_W - 16));
    const frame = this.add.rectangle(0, 0, CARD_W, CARD_H).setOrigin(0).setStrokeStyle(1, COLOR.line).setInteractive({ useHandCursor: true });
    // 밀어서 넘기는 중이면 열지 않음
    frame.on('pointerup', () => !this.drag?.moved && this.showDetail(c));
    parts.push(frame);
    return this.add.container(x, y, parts);
  }

  /** 상세: 세로 카드 (위에 일러스트, 아래에 능력치·어빌리티·필드 말) */
  private showDetail(c: ChessmanDef): void {
    this.detail?.destroy();
    const { width, height } = this.scale;
    const parts: GameObjects.GameObject[] = [];
    const shade = this.add.rectangle(0, 0, width, height, 0x000000, 0.7).setOrigin(0).setInteractive();
    shade.on('pointerdown', () => this.closeDetail());
    parts.push(shade);
    const pw = width - 24;
    const ph = Math.min(height - 40, 1220);
    const [px, py] = [12, (height - ph) / 2];
    parts.push(this.add.rectangle(px, py, pw, ph, 0x24170e).setOrigin(0).setStrokeStyle(3, c.tier === 'hero' ? COLOR.goldN : COLOR.line).setInteractive());

    // 카드 일러스트 (3:4) 왼쪽 + 이름·등급 오른쪽
    const [aw, ah] = [300, 400];
    parts.push(...chessmanPortrait(this, c.id, px + 20, py + 20, aw, ah));
    parts.push(this.add.rectangle(px + 20, py + 20, aw, ah).setOrigin(0).setStrokeStyle(2, ATTR_COLORS[c.attribute]));
    if (!this.textures.exists(assetId.card(c.id))) parts.push(text(this, px + 20 + aw / 2, py + 20 + ah - 8, '카드 일러스트 준비 중', 15, '#e8e8e8').setOrigin(0.5, 1));
    const rx = px + 20 + aw + 20;
    const rw = pw - (rx - px) - 20;
    parts.push(text(this, rx, py + 24, c.name, 30, COLOR.ink, { fontStyle: 'bold', wordWrap: { width: rw, useAdvancedWrap: true } }));
    parts.push(text(this, rx, py + 120, `${rankLabel(c)}\n${ATTRIBUTE_NAMES[c.attribute]} 속성\n불씨 무게(소환수치) ${costOf(c)}`, 20, COLOR.gold, { lineSpacing: 8 }));
    // 내 전적 (연대기의 체스맨별 전적)
    const save = loadSave();
    const mine = save.chessmen[c.id];
    const have = save.cards[c.id] ?? 0;
    const own = have ? `가진 카드 ${have}/${MAX_COPIES}` : c.tier === 'monster' ? '없음' : '없음 (불씨 보관소)';
    parts.push(fitText(text(this, rx, py + 214, `${mine ? `${mine.games}판 ${mine.wins}승` : '낸 적 없음'} · ${own}`, 17, mine || have ? COLOR.ink : COLOR.muted, { fontStyle: 'bold' }), rw));
    // 필드 말 미리보기
    parts.push(text(this, rx, py + 250, '필드 말', 17, COLOR.muted));
    const piece = assetId.piece(c.id);
    if (this.textures.exists(piece)) {
      const img = this.add.image(rx + rw / 2, py + 20 + ah, piece).setOrigin(0.5, 1);
      img.setScale(Math.min(140 / img.height, 1));
      parts.push(img);
    } else parts.push(text(this, rx, py + 280, '말 그림 준비 중', 16, '#6f7f94'));

    let y = py + ah + 50;
    const x = px + 24;
    const stats: [string, number, string][] = [
      ['이동', c.move, `주사위 ${moveDiceText(c)}`],
      ['공격', c.attack, `공격할 때 6면체 ${c.attack}개`],
      ['방어', c.defense, `방어할 때 6면체 ${c.defense}개`],
      ['지력', c.intellect, '3인 팀 지력 자리에서 최종값에 더함'],
    ];
    for (const [label, v, note] of stats) {
      parts.push(text(this, x, y, label, 20, COLOR.muted));
      for (let i = 0; i < 6; i++) parts.push(this.add.rectangle(x + 64 + i * 30, y + 4, 24, 22, i < v ? ATTR_COLORS[c.attribute] : 0x4a3726).setOrigin(0));
      parts.push(text(this, x + 254, y, String(v), 20, COLOR.ink, { fontStyle: 'bold' }));
      parts.push(fitText(text(this, x + 284, y + 2, note, 16, COLOR.muted), pw - 320));
      y += 44;
    }
    y += 16;
    const ab = abilityText(c);
    parts.push(text(this, x, y, `어빌리티 「${ab.name}」`, 22, '#8fd3ff', { fontStyle: 'bold' }));
    y += 38;
    parts.push(text(this, x, y, ab.summary, 18, COLOR.ink, { wordWrap: { width: pw - 48, useAdvancedWrap: true } }));
    parts.push(button(this, px + 20, py + ph - 84, '닫기', () => this.closeDetail(), { w: pw - 40, h: 64, color: COLOR.subtle, align: 'center', size: 22 }));
    this.detail = this.add.container(0, 0, parts).setDepth(100);
  }

  private closeDetail(): void {
    this.detail?.destroy();
    this.detail = null;
  }
}
