import { GameObjects, Scene } from 'phaser';
import { GAUGE_FULL, chessman, item, tilePlace, unitsOf, type GameState, type ItemId, type UnitState } from '../../rules';
import { assetId } from '../assets';
import type { Rect } from '../layout';
import { parchment } from '../chrome';
import { drawOdds, ODDS_H, type OddsBar } from '../oddsBar';
import { pointer } from '../pointer';
import { chessmanFace } from '../portrait';
import { COLOR, playerColor, SLOT_SHORT, button, fitText, hex, mix, personalName, text } from '../theme';

export interface MenuButton {
  label: string;
  onClick: () => void;
  color?: number;
  /** 싸움 미리 셈 막대 (자리가 있을 때만) */
  odds?: OddsBar;
  /** 단추 이름 아래 작은 글 (자리가 있을 때만) */
  sub?: string;
  /** 「배우기」에서 눌러 볼 단추 */
  mark?: boolean;
}

/** 버튼 묶음 */
export interface MenuGroup {
  /** 칸 고르기: 이름과 작은 글이 붙은 단추를 네 칸씩 */
  grid?: boolean;
  /** 몇 개든 한 줄에 둘씩 */
  pair?: boolean;
  buttons: MenuButton[];
}

export interface DockModel {
  state: GameState;
  /** 내 유닛·손패를 보여 줄 플레이어 */
  viewer: number;
  hint: string;
  groups: MenuGroup[];
  /** 손패 카드를 눌렀을 때 (사용 확인 창 등). 없으면 설명만 */
  onCard: (id: ItemId, playable: boolean) => void;
  playable: ReadonlySet<ItemId>;
  /** 「배우기」에서 눌러 볼 카드 */
  markCard?: ItemId;
  onUnit: (unitId: string) => void;
  /** 칸을 고르는 중: 이 유닛만 보이고 손패 대신 단추에 자리를 줌 */
  picking?: string;
}

/** 카드 때 색 (타이틀 단추처럼 밝게): 턴 초록, 전투 전 파랑, 전투 후 빨강 */
const TIMING_COLOR = { turn: 0x2f8a4a, 'pre-battle': 0x2f6fd6, 'post-battle': 0xc8373a };
const CARD = { w: 80, h: 108 };
/** 작은 글이 붙은 단추 높이 */
const SUB_H = 74;
const TIMING_NAME = { turn: '턴', 'pre-battle': '전투 전', 'post-battle': '전투 후' };

/**
 * 세로 화면 아래 (엄지가 닿는 곳): 내 체스맨(누르면 상세) → 손패 → 안내 → 행동 단추.
 * 단추는 높이 52 이상, 글자 15px 이상. 테마 A안: 바랜 양피지 바탕 위 초상 액자, 가죽 띠 단추
 */
export class Dock {
  private root: GameObjects.Container;

  constructor(
    private scene: Scene,
    private rect: Rect,
  ) {
    parchment(scene, rect.x, rect.y, rect.w, rect.h);
    scene.add.rectangle(rect.x, rect.y, rect.w, 4, COLOR.brass).setOrigin(0);
    scene.add.rectangle(rect.x, rect.y + 4, rect.w, 2, COLOR.outline, 0.5).setOrigin(0);
    this.root = scene.add.container(rect.x, rect.y);
  }

  render(m: DockModel): void {
    this.root.removeAll(true);
    const s = m.state;
    // 표시는 다른 것에 가리지 않게 마지막에 얹음
    let mark: Rect | null = null;
    const w = this.rect.w;
    let y = 10;

    // 내 체스맨: 두 개씩 한 줄
    const units = unitsOf(s, m.viewer).filter((u) => !m.picking || u.id === m.picking);
    const uw = (w - 24) / 2;
    units.forEach((u, i) => this.renderUnit(s, u, 8 + (i % 2) * (uw + 8), y + Math.floor(i / 2) * 76, uw, () => m.onUnit(u.id)));
    y += Math.max(1, Math.ceil(units.length / 2)) * 76 + 2;

    if (m.picking) {
      // 안내는 유닛 오른쪽 빈자리에
      const x = uw + 26;
      const hint = text(this.scene, x, 12, m.hint, 18, COLOR.paperAccent, { wordWrap: { width: w - x - 10, useAdvancedWrap: true } });
      this.add(hint);
      return this.renderButtons(m.groups, Math.max(y + 4, 12 + hint.height + 8), null);
    }

    // 손패 (최대 5장) + 오른쪽에 안내
    const viewer = s.players[m.viewer];
    viewer.hand.forEach((id, i) => this.renderCard(id, 8 + i * (CARD.w + 6), y, m.playable.has(id), () => m.onCard(id, m.playable.has(id))));
    const at = m.markCard ? viewer.hand.indexOf(m.markCard) : -1;
    if (at >= 0) mark = { x: 8 + at * (CARD.w + 6), y, w: CARD.w, h: CARD.h };
    const handW = viewer.hand.length ? viewer.hand.length * (CARD.w + 6) + 6 : 0;
    if (!viewer.hand.length) this.add(text(this.scene, 12, y + 4, '손패 없음', 18, COLOR.paperMuted));
    const hintX = Math.max(handW + 8, viewer.hand.length ? 0 : 110);
    const hintW = w - hintX - 12;
    const hint = text(this.scene, hintX, y + 2, m.hint, 19, COLOR.paperAccent, { wordWrap: { width: hintW, useAdvancedWrap: true } });
    this.add(hint);
    y += Math.max(viewer.hand.length ? CARD.h : 30, hint.height) + 10;
    this.renderButtons(m.groups, y, mark);
  }

  /** 행동 단추 */
  private renderButtons(groups: readonly MenuGroup[], top: number, mark: Rect | null): void {
    const w = this.rect.w;
    let y = top;
    const bottom = this.rect.h - 10;
    for (const g of groups) {
      if (g.grid) {
        // 뒤에 올 단추 한 줄(취소)을 남기고 높이를 맞춤
        const cols = g.buttons.length > 16 ? 5 : 4;
        const rows = Math.ceil(g.buttons.length / cols);
        const bw = (w - 16 - (cols - 1) * 6) / cols;
        const h = Math.max(50, Math.min(72, Math.floor((bottom - 66 - y) / rows) - 6));
        g.buttons.forEach((b, i) => {
          const c = button(this.scene, 8 + (i % cols) * (bw + 6), y + Math.floor(i / cols) * (h + 6), b.label, b.onClick, { w: bw, h, color: b.color, align: 'center', size: 21, labelY: Math.round(h * 0.32) });
          c.add(fitText(text(this.scene, bw / 2, Math.round(h * 0.72), b.sub ?? '', 17, '#ffffff', { fontStyle: '700', stroke: '#1a1009', strokeThickness: 3 }).setOrigin(0.5), bw - 12, 14));
          this.add(c);
        });
        y += rows * (h + 6);
      } else {
        // 넓은 단추. 자리가 모자라거나 3개 이상이면 두 칸씩
        const room = Math.max(1, Math.floor((bottom - y + 6) / 66));
        const cols = g.pair || g.buttons.length > room || g.buttons.length >= 3 ? 2 : 1;
        const bw = cols === 2 ? (w - 22) / 2 : w - 16;
        const rows = Array.from({ length: Math.ceil(g.buttons.length / cols) }, (_, r) => g.buttons.slice(r * cols, (r + 1) * cols));
        // 미리 셈이 붙은 줄은 단추를 높임. 다 넣을 자리가 없으면 모두 원래 높이로 (이름만)
        // (작은 글만 있으면 조금 낮춰서라도 넣음)
        const each = Math.floor((bottom - y + 6) / rows.length) - 6;
        const sub = Math.min(SUB_H, Math.max(64, each));
        const tall = rows.map((r) => (r.some((b) => b.odds) ? ODDS_H : r.some((b) => b.sub) ? sub : 60));
        const fits = tall.reduce((a, h) => a + h + 6, -6) <= bottom - y;
        rows.forEach((r, k) => {
          const h = fits ? tall[k] : 60;
          r.forEach((b, col) => {
            const x = 8 + col * (bw + 6);
            const extra = h > 60 && (b.odds || b.sub);
            const c = button(this.scene, x, y, b.label, b.onClick, { w: bw, h, color: b.color, size: cols === 2 ? 20 : 22, align: cols === 2 ? 'center' : 'left', labelY: extra ? (h < SUB_H ? 21 : 23) : undefined });
            if (h > 60 && b.odds) c.add(drawOdds(this.scene, b.odds, 14, 42, bw - 28));
            else if (h > 60 && b.sub) c.add(fitText(text(this.scene, cols === 2 ? bw / 2 : 18, h - 22, b.sub, 18, '#ffffff', { fontStyle: '700', stroke: '#1a1009', strokeThickness: 3 }).setOrigin(cols === 2 ? 0.5 : 0, 0.5), bw - 28, 15));
            this.add(c);
            if (b.mark) mark = { x, y, w: bw, h };
          });
          y += h + 6;
        });
      }
    }
    if (mark) this.add(pointer(this.scene, mark.x, mark.y, mark.w, mark.h));
  }

  private renderUnit(s: GameState, u: UnitState, x: number, y: number, w: number, onTap: () => void): void {
    const sc = this.scene;
    const h = 70;
    const color = playerColor(u.owner);
    const bg = sc.add.rectangle(x, y, w, h, COLOR.paperDark).setOrigin(0).setStrokeStyle(2, COLOR.brass).setInteractive({ useHandCursor: true });
    bg.on('pointerdown', onTap);
    this.add(bg);
    const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
    for (const o of chessmanFace(sc, lead.chessman, x + 5, y + 5, 60, color)) this.add(o);
    const status = [u.jail > 0 ? `감옥${u.jail}` : '', u.luck === 'high' ? '행운' : u.luck === 'low' ? '불운' : '', u.effects.length ? `효과${u.effects.length}` : ''].filter(Boolean).join('·');
    const name = `${personalName(chessman(lead.chessman).name)}${u.members.length > 1 ? ' 팀' : ''}`;
    this.add(fitText(text(sc, x + 72, y + 4, name, 20, COLOR.paperInk, { fontStyle: 'bold' }), w - 170, 17));
    this.add(fitText(text(sc, x + w - 8, y + 6, `${tilePlace(s, u.tile)}${status ? ` ${status}` : ''} ▸`, 17, COLOR.paperMuted).setOrigin(1, 0), 100, 14));
    // 팀원별 게이지 (3명이면 좁게)
    const n = u.members.length;
    const slotW = (w - 78) / n;
    u.members.forEach((m, i) => {
      const gx = x + 72 + i * slotW;
      const bar = slotW - 30;
      const full = m.gauge >= GAUGE_FULL;
      this.add(text(sc, gx, y + 37, SLOT_SHORT[m.slot], 18, COLOR.paperMuted, { fontStyle: 'bold' }));
      this.add(sc.add.rectangle(gx + 22, y + 43, bar, 14, 0x3a2414).setOrigin(0).setStrokeStyle(1, COLOR.outline));
      this.add(sc.add.rectangle(gx + 22, y + 43, (bar * m.gauge) / GAUGE_FULL, 14, full ? COLOR.goldN : 0xe0893a).setOrigin(0));
    });
  }

  /**
   * 손패 카드 (단추와 같은 둥근 게임 느낌): 때(턴·전투 전·전투 후) 색 테두리, 위쪽 밝은 띠,
   * 가운데 그림 창(그림이 없으면 이름), 아래 때 이름표. 지금 쓸 수 있으면 금빛 테두리로 빛남
   */
  private renderCard(id: ItemId, x: number, y: number, playable: boolean, onTap: () => void): void {
    const sc = this.scene;
    const def = item(id);
    const { w: cw, h: ch } = CARD;
    const base = TIMING_COLOR[def.timing];
    const edge = mix(base, 0x000000, 0.6);
    const parts: GameObjects.GameObject[] = [];
    const g = sc.add.graphics();
    if (playable) g.fillStyle(COLOR.goldN, 0.55).fillRoundedRect(-5, -5, cw + 10, ch + 10, 15);
    g.fillStyle(0x000000, 0.35).fillRoundedRect(1, 4, cw, ch, 12);
    g.fillStyle(playable ? COLOR.goldN : edge, 1).fillRoundedRect(-2, -2, cw + 4, ch + 4, 13);
    g.fillStyle(base, 1).fillRoundedRect(1, 1, cw - 2, ch - 2, 11);
    g.fillStyle(mix(base, 0xffffff, 0.3), 1).fillRoundedRect(3, 3, cw - 6, 22, { tl: 9, tr: 9, bl: 4, br: 4 });
    // 그림 창
    const win = { x: 6, y: 8, w: cw - 12, h: ch - 36 };
    g.fillStyle(mix(base, 0x000000, 0.45), 1).fillRoundedRect(win.x - 1, win.y - 1, win.w + 2, win.h + 2, 7);
    parts.push(g);
    const key = assetId.item(id);
    if (sc.textures.exists(key)) {
      const img = sc.add.image(win.x, win.y, key).setOrigin(0);
      const scale = win.w / img.width;
      // 그림 위쪽 30% 자리부터 창 높이만큼 (자른 만큼 위로 올림)
      const cropY = Math.max(0, (img.height - win.h / scale) * 0.3);
      img.setScale(scale).setCrop(0, cropY, img.width, win.h / scale);
      img.y = win.y - cropY * scale;
      parts.push(img);
    } else {
      parts.push(text(sc, cw / 2, win.y + win.h / 2, def.name, 17, '#ffffff', { fontStyle: '800', align: 'center', stroke: hex(edge), strokeThickness: 3, wordWrap: { width: win.w - 2, useAdvancedWrap: true } }).setOrigin(0.5));
    }
    // 아래 띠: 그림이 있으면 이름, 없으면 때
    const label = sc.textures.exists(key) ? def.name : TIMING_NAME[def.timing];
    parts.push(fitText(text(sc, cw / 2, ch - 13, label, 15, '#ffffff', { fontStyle: '800', stroke: hex(edge), strokeThickness: 3 }).setOrigin(0.5), cw - 8, 12));
    const hit = sc.add.rectangle(0, 0, cw, ch, 0x000000, 0).setOrigin(0);
    parts.push(hit);
    const c = sc.add.container(x, y, parts).setAlpha(playable ? 1 : 0.7);
    hit.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      c.y = y + 2;
      sc.time.delayedCall(110, () => (c.y = y));
      onTap();
    });
    this.add(c);
  }

  private add(o: GameObjects.GameObject): void {
    this.root.add(o);
  }
}
