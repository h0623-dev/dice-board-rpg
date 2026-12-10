import { GameObjects, Scene } from 'phaser';
import { ATTRIBUTE_NAMES, CHESSMEN, type ChessmanDef } from '../rules';
import { assetId } from './assets';
import { TIER_NAMES, abilityText, costOf, moveDiceText, rankLabel } from './chessmanInfo';
import { chessmanPortrait } from './portrait';
import { ATTR_COLORS, COLOR, button, fitText, text } from './theme';

type Filter = 'all' | ChessmanDef['tier'];

const COLS = 6;
const CARD_W = 196;
const CARD_H = 196;
const GAP = 12;
const TOP = 84;

/** 체스맨 도감: 18종 카드 목록 → 누르면 상세 (그림이 없으면 플레이스홀더) */
export class CollectionScene extends Scene {
  private filter: Filter = 'all';
  private grid!: GameObjects.Container;
  private tabs!: GameObjects.Container;
  private detail: GameObjects.Container | null = null;

  constructor() {
    super('collection');
  }

  create(): void {
    this.detail = null;
    button(this, 16, 14, '◀ 처음', () => this.scene.start('title'), { w: 100, h: 52, color: COLOR.subtle, align: 'center', size: 19 });
    text(this, 132, 40, `체스맨 도감 ${CHESSMEN.length}종`, 28, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    this.tabs = this.add.container(0, 0);
    this.grid = this.add.container(0, 0);
    this.drawTabs();
    this.drawGrid();
  }

  private drawTabs(): void {
    this.tabs.removeAll(true);
    const tabs: [Filter, string][] = [
      ['all', '전체'],
      ['basic', TIER_NAMES.basic],
      ['normal', TIER_NAMES.normal],
      ['hero', TIER_NAMES.hero],
    ];
    tabs.forEach(([f, label], i) => {
      const count = f === 'all' ? CHESSMEN.length : CHESSMEN.filter((c) => c.tier === f).length;
      this.tabs.add(
        button(this, 760 + i * 128, 14, `${label} ${count}`, () => ((this.filter = f), this.drawTabs(), this.drawGrid()), {
          w: 120,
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
    const list = CHESSMEN.filter((c) => this.filter === 'all' || c.tier === this.filter);
    const left = (this.scale.width - (COLS * CARD_W + (COLS - 1) * GAP)) / 2;
    list.forEach((c, i) => {
      const x = left + (i % COLS) * (CARD_W + GAP);
      const y = TOP + Math.floor(i / COLS) * (CARD_H + GAP);
      this.grid.add(this.card(c, x, y));
    });
  }

  private card(c: ChessmanDef, x: number, y: number): GameObjects.Container {
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, CARD_W, CARD_H, COLOR.panelDark).setOrigin(0)];
    parts.push(...chessmanPortrait(this, c.id, 0, 0, CARD_W, 124));
    if (c.tier === 'hero') parts.push(this.add.rectangle(0, 0, CARD_W, 124).setOrigin(0).setStrokeStyle(3, COLOR.goldN));
    parts.push(this.add.rectangle(CARD_W - 8, 8, 56, 24, ATTR_COLORS[c.attribute]).setOrigin(1, 0).setStrokeStyle(1, COLOR.outline));
    parts.push(text(this, CARD_W - 36, 20, ATTRIBUTE_NAMES[c.attribute], 14, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    parts.push(fitText(text(this, 10, 132, c.name, 19, COLOR.ink, { fontStyle: 'bold' }), CARD_W - 20));
    parts.push(text(this, 10, 160, `${rankLabel(c)} · 이${c.move} 공${c.attack} 방${c.defense} 지${c.intellect}`, 15, COLOR.muted));
    const frame = this.add.rectangle(0, 0, CARD_W, CARD_H).setOrigin(0).setStrokeStyle(1, COLOR.line).setInteractive({ useHandCursor: true });
    frame.on('pointerdown', () => this.showDetail(c));
    parts.push(frame);
    return this.add.container(x, y, parts);
  }

  private showDetail(c: ChessmanDef): void {
    this.detail?.destroy();
    const { width, height } = this.scale;
    const parts: GameObjects.GameObject[] = [];
    const shade = this.add.rectangle(0, 0, width, height, 0x000000, 0.65).setOrigin(0).setInteractive();
    shade.on('pointerdown', () => this.closeDetail());
    parts.push(shade);
    const [pw, ph] = [1000, 560];
    const [px, py] = [(width - pw) / 2, (height - ph) / 2 + 10];
    parts.push(this.add.rectangle(px, py, pw, ph, 0x10161f).setOrigin(0).setStrokeStyle(3, c.tier === 'hero' ? COLOR.goldN : COLOR.line).setInteractive());

    // 카드 일러스트 (3:4)
    parts.push(...chessmanPortrait(this, c.id, px + 24, py + 24, 384, 512));
    parts.push(this.add.rectangle(px + 24, py + 24, 384, 512).setOrigin(0).setStrokeStyle(2, ATTR_COLORS[c.attribute]));
    if (!this.textures.exists(assetId.card(c.id))) {
      parts.push(text(this, px + 216, py + 516, '카드 일러스트 준비 중 (Codex)', 15, '#e8e8e8').setOrigin(0.5, 1));
    }

    const x = px + 436;
    let y = py + 28;
    parts.push(text(this, x, y, c.name, 34, COLOR.ink, { fontStyle: 'bold' }));
    y += 52;
    parts.push(text(this, x, y, `${rankLabel(c)} · ${ATTRIBUTE_NAMES[c.attribute]} 속성 · 소환수치 ${costOf(c)}`, 20, COLOR.gold));
    y += 48;

    const stats: [string, number, string][] = [
      ['이동', c.move, `주사위 ${moveDiceText(c)}`],
      ['공격', c.attack, `공격할 때 6면체 ${c.attack}개`],
      ['방어', c.defense, `방어할 때 6면체 ${c.defense}개`],
      ['지력', c.intellect, '3인 팀 지력 자리에서 최종값에 더함'],
    ];
    for (const [label, v, note] of stats) {
      parts.push(text(this, x, y, label, 20, COLOR.muted));
      for (let i = 0; i < 6; i++) parts.push(this.add.rectangle(x + 64 + i * 30, y + 4, 24, 22, i < v ? ATTR_COLORS[c.attribute] : 0x2a3546).setOrigin(0));
      parts.push(text(this, x + 260, y, String(v), 20, COLOR.ink, { fontStyle: 'bold' }));
      parts.push(text(this, x + 290, y + 2, note, 16, COLOR.muted));
      y += 40;
    }
    y += 12;
    const ab = abilityText(c);
    parts.push(text(this, x, y, `어빌리티 「${ab.name}」`, 22, '#8fd3ff', { fontStyle: 'bold' }));
    y += 36;
    parts.push(text(this, x, y, ab.summary, 18, COLOR.ink, { wordWrap: { width: 520, useAdvancedWrap: true } }));
    y += 64;

    // 필드 말 미리보기
    parts.push(text(this, x, y, '필드 말', 18, COLOR.muted));
    const piece = assetId.piece(c.id);
    if (this.textures.exists(piece)) {
      const img = this.add.image(x + 140, py + ph - 24, piece).setOrigin(0.5, 1);
      img.setScale(Math.min(150 / img.height, 1));
      parts.push(img);
    } else {
      parts.push(text(this, x, y + 30, '3D 모델 렌더 준비 중 (Tripo)', 16, '#6f7f94'));
    }
    parts.push(button(this, px + pw - 140, py + ph - 72, '닫기', () => this.closeDetail(), { w: 116, h: 52, color: COLOR.subtle, align: 'center' }));
    this.detail = this.add.container(0, 0, parts).setDepth(100);
  }

  private closeDetail(): void {
    this.detail?.destroy();
    this.detail = null;
  }
}
