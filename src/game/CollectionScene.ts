import { GameObjects } from 'phaser';
import { ATTRIBUTE_NAMES, CHESSMEN, MAX_COPIES, chessman, duelChance, ownedKinds, type ChessmanDef } from '../rules';
import { CardListScene } from './cardList';
import { abilityText, costOf, moveDiceText, rankLabel } from './chessmanInfo';
import { chessmanPortrait } from './portrait';
import { loadSave } from './save';
import { ATTR_COLORS, COLOR, button, fitText, text } from './theme';

/** 도감 「불씨 명부」: 79종을 큰 카드로 보고, 누르면 상세 장면. 두 체스맨을 나란히 비교할 수도 있음 */
export class CollectionScene extends CardListScene {
  protected readonly look = { title: '불씨 명부', back: '◀ 처음', art: 'screen-bg-collection', viewKey: 'collection-view' };
  /** 비교 [제안 2026-12-17]: 먼저 고른 체스맨 (다음에 누르는 카드와 나란히) */
  private compareWith: ChessmanDef | null = null;
  private compareBar: GameObjects.Container | null = null;
  private sheet: GameObjects.Container | null = null;
  private from: 'title' | 'chronicle' = 'title';

  constructor() {
    super('collection');
  }

  create(data?: { open?: string; back?: 'chronicle' }): void {
    this.compareWith = null;
    this.compareBar = null;
    this.sheet = null;
    this.from = data?.back ?? 'title';
    this.look.back = this.from === 'chronicle' ? '◀ 연대기' : '◀ 처음';
    this.build();
    // 바로 열 체스맨 (연대기에서 누른 줄)
    if (data?.open && CHESSMEN.some((c) => c.id === data.open)) this.openDetail(chessman(data.open).id);
  }

  protected leave(): void {
    this.scene.start(this.from);
  }

  protected source(): ChessmanDef[] {
    return [...CHESSMEN];
  }

  protected covered(): boolean {
    return super.covered() || !!this.sheet;
  }

  /** 모은 체스맨 수와 진척 막대 · 불씨 보관소로 */
  protected corner(put: (o: GameObjects.GameObject) => void): void {
    const W = this.scale.width;
    const got = ownedKinds(loadSave());
    put(text(this, W - 180, 30, `${got} / ${CHESSMEN.length}`, 23, COLOR.ink, { fontStyle: '900' }).setOrigin(1, 0.5));
    put(this.add.rectangle(W - 330, 50, 150, 9, 0x000000, 0.6).setOrigin(0));
    put(this.add.rectangle(W - 330, 50, 150 * (got / CHESSMEN.length), 9, COLOR.goldN).setOrigin(0));
    put(button(this, W - 164, 14, '불씨 보관소', () => this.scene.start('shop', { back: 'collection' }), { w: 152, h: 54, size: 20, align: 'center', color: 0x8a5a18 }));
  }

  /** 가진 장 수를 작은 카드 세 장으로 */
  protected foot(c: ChessmanDef, x: number, y: number, w: number): GameObjects.GameObject[] {
    const have = loadSave().cards[c.id] ?? 0;
    const g = this.add.graphics();
    for (let i = 0; i < MAX_COPIES; i++) g.fillStyle(0x160a08, 0.9).fillRoundedRect(x + w / 2 - 38 + i * 27, y + 8, 21, 25, 4).fillStyle(i < have ? COLOR.goldN : 0x4a3a34, 1).fillRoundedRect(x + w / 2 - 36 + i * 27, y + 10, 17, 21, 3);
    return [g];
  }

  /** 카드를 눌렀을 때: 비교할 체스맨을 고르는 중이면 비교, 아니면 상세 */
  protected pick(c: ChessmanDef): void {
    const a = this.compareWith;
    if (!a && this.compareBar) return; // 비교 단추를 누른 손가락이 떨어지는 순간
    if (!a) return this.openDetail(c.id);
    if (a.id === c.id) return;
    this.endCompare();
    this.showCompare(a, c);
  }

  /** 비교 고르기: 아래에 띠를 띄우고 다음에 누르는 카드와 비교 */
  protected compare(c: ChessmanDef): void {
    this.closeCompare();
    this.endCompare();
    // 단추를 누른 손가락을 뗄 때 그 아래 카드가 골라지지 않게, 손을 뗀 뒤부터 고름
    this.input.once('pointerup', () => this.time.delayedCall(0, () => this.compareBar && (this.compareWith = c)));
    const { width: W, height: H } = this.scale;
    const bg = this.add.rectangle(0, H - 92, W, 92, 0x12203a, 0.96).setOrigin(0).setInteractive();
    const t = fitText(text(this, 20, H - 46, `「${c.name}」과(와) 비교할 체스맨을 누르세요`, 19, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 190);
    const cancel = button(this, W - 150, H - 74, '그만두기', () => this.endCompare(), { w: 136, h: 56, size: 19, align: 'center', color: COLOR.subtle });
    this.compareBar = this.add.container(0, 0, [bg, t, cancel]).setDepth(60);
  }

  private endCompare(): void {
    this.compareWith = null;
    this.compareBar?.destroy();
    this.compareBar = null;
  }

  /** 두 체스맨 나란히: 그림·등급·속성·소환수치·능력치(높은 쪽 강조)·이동 주사위·어빌리티·가진 카드 */
  private showCompare(a: ChessmanDef, b: ChessmanDef): void {
    this.closeCompare();
    const { width, height } = this.scale;
    const parts: GameObjects.GameObject[] = [];
    const shade = this.add.rectangle(0, 0, width, height, 0x000000, 0.7).setOrigin(0).setInteractive();
    shade.on('pointerdown', () => this.closeCompare());
    parts.push(shade);
    const pw = width - 24;
    const ph = Math.min(height - 40, 1240);
    const [px, py] = [12, (height - ph) / 2];
    parts.push(this.add.rectangle(px, py, pw, ph, 0x24170e).setOrigin(0).setStrokeStyle(3, COLOR.line).setInteractive());
    const colW = (pw - 60) / 2;
    const colX = [px + 20, px + 40 + colW];
    const pair = [a, b];
    const save = loadSave();
    // 그림 (3:4), 이름, 등급·속성
    const artH = Math.round(colW * 0.8);
    pair.forEach((c, i) => {
      parts.push(...chessmanPortrait(this, c.id, colX[i], py + 20, colW, artH));
      parts.push(this.add.rectangle(colX[i], py + 20, colW, artH).setOrigin(0).setStrokeStyle(2, ATTR_COLORS[c.attribute]));
      parts.push(fitText(text(this, colX[i] + colW / 2, py + artH + 44, c.name, 22, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), colW));
      parts.push(fitText(text(this, colX[i] + colW / 2, py + artH + 76, `${rankLabel(c)} · ${ATTRIBUTE_NAMES[c.attribute]}`, 17, COLOR.gold).setOrigin(0.5), colW));
    });
    parts.push(text(this, width / 2, py + 20 + artH / 2, 'VS', 30, COLOR.gold, { fontStyle: '900', stroke: '#000000', strokeThickness: 6 }).setOrigin(0.5));
    // 수치 줄: 가운데 이름, 양쪽 값 (더 높은 쪽 초록, 소환수치는 낮은 쪽이 가벼움)
    let y = py + artH + 112;
    const rows: [string, number, number, boolean][] = [
      ['소환수치', costOf(a), costOf(b), false],
      ['이동', a.move, b.move, true],
      ['공격', a.attack, b.attack, true],
      ['방어', a.defense, b.defense, true],
      ['지력', a.intellect, b.intellect, true],
    ];
    const GOOD = '#9be37a';
    for (const [label, va, vb, higher] of rows) {
      parts.push(this.add.rectangle(px + 16, y - 4, pw - 32, 44, 0x000000, 0.22).setOrigin(0));
      parts.push(text(this, width / 2, y + 18, label, 18, COLOR.muted).setOrigin(0.5));
      const better = (x: number, o: number) => (higher ? x > o : x < o);
      [va, vb].forEach((v, i) => {
        const o = i === 0 ? vb : va;
        const cx = i === 0 ? colX[0] + colW / 2 - 40 : colX[1] + colW / 2 + 40;
        parts.push(text(this, cx, y + 18, `${v}`, 24, better(v, o) ? GOOD : COLOR.ink, { fontStyle: better(v, o) ? '900' : 'normal' }).setOrigin(0.5));
      });
      y += 50;
    }
    parts.push(text(this, width / 2, y + 4, '초록 = 더 좋은 쪽 (소환수치는 낮을수록 가벼움)', 16, COLOR.muted).setOrigin(0.5));
    y += 36;
    // 혼자 맞붙으면 [제안 2026-12-17]: 한쪽이 공격·다른 쪽이 방어할 때 공격 쪽이 이길 확률 (어빌리티·카드·지력 빼고)
    const pct = (p: number) => `${Math.round(p * 100)}%`;
    parts.push(this.add.rectangle(px + 16, y - 6, pw - 32, 104, 0x3a2a14, 0.9).setOrigin(0).setStrokeStyle(1, COLOR.brass));
    parts.push(text(this, width / 2, y + 14, '혼자 맞붙으면 (어빌리티·카드·지원 빼고)', 17, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
    [[a, b], [b, a]].forEach(([x, z], i) => {
      const p = duelChance(x, z);
      const tone = p >= 0.6 ? GOOD : p <= 0.4 ? '#ff8a7a' : COLOR.ink;
      parts.push(fitText(text(this, width / 2, y + 46 + i * 32, `${x.name} 공격 ${x.attack} → ${z.name} 방어 ${z.defense} : 공격 쪽이 이길 확률 ${pct(p)}`, 18, tone, { fontStyle: 'bold' }).setOrigin(0.5), pw - 48));
    });
    y += 114;
    // 이동 주사위 · 어빌리티 · 가진 카드
    pair.forEach((c, i) => {
      let cy = y;
      const ab = abilityText(c);
      const lines = [
        [`이동 주사위 ${moveDiceText(c)}`, COLOR.ink, 17, 'normal'],
        [`「${ab.name}」`, '#8fd3ff', 19, 'bold'],
      ] as const;
      for (const [s, col, size, weight] of lines) {
        const t = text(this, colX[i], cy, s, size, col, { fontStyle: weight, wordWrap: { width: colW, useAdvancedWrap: true } });
        parts.push(t);
        cy += t.height + 6;
      }
      const sum = text(this, colX[i], cy, ab.summary, 16, COLOR.muted, { wordWrap: { width: colW, useAdvancedWrap: true } });
      parts.push(sum);
      cy += sum.height + 10;
      const have = save.cards[c.id] ?? 0;
      const mine = save.chessmen[c.id];
      parts.push(fitText(text(this, colX[i], cy, `${have ? `가진 카드 ${have}/${MAX_COPIES}` : '가진 카드 없음'}${mine ? ` · ${mine.games}판 ${mine.wins}승` : ''}`, 16, have ? COLOR.ink : COLOR.muted), colW));
    });
    const half = (pw - 52) / 2;
    parts.push(button(this, px + 20, py + ph - 84, '오른쪽 바꾸기', () => this.compare(a), { w: half, h: 64, color: 0x2f6fd6, align: 'center', size: 19 }));
    parts.push(button(this, px + 32 + half, py + ph - 84, '닫기', () => this.closeCompare(), { w: half, h: 64, color: COLOR.subtle, align: 'center', size: 22 }));
    this.sheet = this.add.container(0, 0, parts).setDepth(100);
  }

  private closeCompare(): void {
    this.sheet?.destroy();
    this.sheet = null;
  }
}
