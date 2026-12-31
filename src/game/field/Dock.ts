import { GameObjects, Scene } from 'phaser';
import { GAUGE_FULL, chessman, item, tilePlace, unitsOf, type GameState, type ItemId, type TileKind, type UnitState } from '../../rules';
import { assetId } from '../assets';
import { calm } from '../calm';
import { DOCK_MAX, DOCK_MIN, type Rect } from '../layout';
import { leather } from '../chrome';
import { tilePad } from '../fieldPanels';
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
  /** 단추 왼쪽에 그릴 발판 (갈림길: 첫 칸 → 멈출 칸) */
  tiles?: readonly TileKind[];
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
  /**
   * 아래 칸 모양 [제안 2026-12-31]. wait: 한 줄로 접힘 · turn: 내 차례 시작 (말, 손패, 쓸 수 있는 능력) ·
   * choice: 지금 고를 것만 · hidden: 전투 중이라 화면 밖으로
   */
  mode: DockMode;
  /** 북이 굴릴 말. 굴릴 수 있는 말이 여럿이면 칩을 눌러 바꿈 */
  roller?: string;
  rollable?: ReadonlySet<string>;
  onRoller?: (unitId: string) => void;
}

export type DockMode = 'wait' | 'turn' | 'choice' | 'hidden';

/** 카드 때 색 (타이틀 단추처럼 밝게): 턴 초록, 전투 전 파랑, 전투 후 빨강 */
const TIMING_COLOR = { turn: 0x2f8a4a, 'pre-battle': 0x2f6fd6, 'post-battle': 0xc8373a };
const CARD = { w: 92, h: 122 };
/** 손패는 다섯 장까지: 빈자리도 옅은 틀로 보임 */
const HAND_MAX = 5;
/** 접힌 칸의 작은 손패 */
const MINI_CARD = { w: 54, h: 74 };
/** 칸이 오르내리는 시간 */
const SLIDE_MS = 190;
/** 작은 글이 붙은 단추 높이 */
const SUB_H = 74;
const TIMING_NAME = { turn: '턴', 'pre-battle': '전투 전', 'post-battle': '전투 후' };

/**
 * 세로 화면 아래 (엄지가 닿는 곳). 고를 것이 없으면 내 체스맨과 손패가 한 줄로 접히고, 고를 것이 생기면 필요한 만큼만 올라옴.
 * 단추는 높이 50 이상, 글자 17px 이상. 창(panel.ts)과 같은 가죽 바탕에 금테, 그 위에 초상과 손패
 */
export class Dock {
  private root: GameObjects.Container;
  private body: GameObjects.Container;
  /** 지금 화면에 보이는 높이와 가는 중인 높이 */
  private shown = DOCK_MIN;
  private goal = DOCK_MIN;
  private slide: Phaser.Tweens.Tween | null = null;

  /** onMove: 칸 위쪽 끝이 움직일 때마다 (판과 단추들이 따라 움직임) */
  constructor(
    private scene: Scene,
    private rect: Rect,
    private onMove: (top: number) => void,
  ) {
    const w = rect.w;
    const shadow = scene.add.graphics();
    for (let i = 0; i < 6; i++) shadow.fillStyle(0x000000, 0.09).fillRect(0, -3 * (i + 1), w, 3 * (i + 1));
    const back = scene.add.rectangle(0, 0, w, DOCK_MAX + 40, 0x000000, 0.001).setOrigin(0).setInteractive();
    this.body = scene.add.container(0, 0);
    this.root = scene.add.container(rect.x, this.top, [shadow, back, leather(scene, 0, 0, w, DOCK_MAX + 40), scene.add.rectangle(0, 0, w, DOCK_MAX + 40, 0x140a04, 0.42).setOrigin(0), scene.add.rectangle(0, 0, w, 4, 0xe9bf62).setOrigin(0), scene.add.rectangle(0, 4, w, 2, COLOR.outline, 0.8).setOrigin(0), scene.add.rectangle(0, 8, w, 1, 0xe9bf62, 0.35).setOrigin(0), this.body]);
    // 전투 무대(200) 위, 판 단추(300) 아래
    this.root.setDepth(250);
  }

  /** 칸 위쪽 끝의 화면 높이 */
  get top(): number {
    return this.rect.y + this.rect.h - this.shown;
  }

  private setHeight(h: number): void {
    if (h === this.goal && !this.slide) return;
    this.goal = h;
    this.slide?.remove();
    this.slide = null;
    const put = (v: number) => {
      this.shown = v;
      this.root.setY(this.top);
      this.onMove(this.top);
    };
    if (calm() || h === this.shown) return put(h);
    const from = this.shown;
    this.slide = this.scene.tweens.addCounter({ from: 0, to: 1, duration: SLIDE_MS, ease: 'Cubic.easeOut', onUpdate: (t) => put(Math.round(from + (h - from) * (t.getValue() ?? 1))), onComplete: () => ((this.slide = null), put(h)) });
  }

  render(m: DockModel): void {
    this.body.removeAll(true);
    if (m.mode === 'hidden') return this.setHeight(0);
    if (m.mode === 'wait') {
      this.renderSlim(m);
      return this.setHeight(DOCK_MIN);
    }
    const end = m.mode === 'turn' ? this.renderTurn(m) : this.renderChoice(m);
    this.setHeight(Math.min(DOCK_MAX, Math.max(DOCK_MIN, Math.ceil(end) + 8)));
  }

  /** 접힌 한 줄: 내 말 칩과 작은 손패 (누르면 정보) */
  private renderSlim(m: DockModel): void {
    const w = this.rect.w;
    const units = unitsOf(m.state, m.viewer);
    const hand = m.state.players[m.viewer].hand;
    const step = MINI_CARD.w + 5;
    // 알릴 말이 있으면 손패 자리에
    const right = m.hint ? 330 : hand.length * step;
    const uw = Math.min(236, (w - 16 - right - 6 * units.length) / Math.max(1, units.length));
    units.forEach((u, i) => this.renderUnit(m.state, u, 8 + i * (uw + 6), 12, uw, () => m.onUnit(u.id)));
    if (m.hint) this.add(text(this.scene, w - 322, DOCK_MIN / 2 + 2, m.hint, 18, '#ffd98a', { fontStyle: 'bold', wordWrap: { width: 312, useAdvancedWrap: true } }).setOrigin(0, 0.5));
    else hand.forEach((id, i) => this.renderCard(id, w - 8 - (hand.length - i) * step + 5, 11, false, () => m.onCard(id, false), MINI_CARD));
  }

  /** 내 차례 시작: 말 칩 → 손패 → 쓸 수 있는 능력. 굴리기는 판 위의 북 하나로만 */
  private renderTurn(m: DockModel): number {
    const s = m.state;
    const w = this.rect.w;
    const uw = (w - 24) / 2;
    const units = unitsOf(s, m.viewer);
    const many = (m.rollable?.size ?? 0) > 1;
    units.forEach((u, i) => {
      const can = many && !!m.rollable?.has(u.id);
      const tap = () => (can && u.id !== m.roller ? m.onRoller?.(u.id) : m.onUnit(u.id));
      this.renderUnit(s, u, 8 + (i % 2) * (uw + 8), 16 + Math.floor(i / 2) * 80, uw, tap, can ? (u.id === m.roller ? 'on' : 'off') : undefined);
    });
    let y = 16 + Math.max(1, Math.ceil(units.length / 2)) * 80;
    const hand = s.players[m.viewer].hand;
    const handW = HAND_MAX * (CARD.w + 6);
    // 안내: 말이 홀수면 그 옆 빈자리, 아니면 손패 옆
    const beside = units.length % 2 === 1;
    const hx = beside ? uw + 26 : handW + 18;
    const hint = text(this.scene, hx, beside ? y - 72 : y + 8, m.hint, 19, '#ffd98a', { fontStyle: 'bold', wordWrap: { width: w - hx - 12, useAdvancedWrap: true } });
    this.add(hint);
    let mark: Rect | null = null;
    // 빈 손패 자리
    if (hand.length) {
      const g = this.scene.add.graphics();
      for (let i = hand.length; i < HAND_MAX; i++) g.fillStyle(0x000000, 0.28).fillRoundedRect(8 + i * (CARD.w + 6), y + 2, CARD.w, CARD.h, 12).lineStyle(1.5, COLOR.brass, 0.35).strokeRoundedRect(8 + i * (CARD.w + 6), y + 2, CARD.w, CARD.h, 12);
      this.add(g);
    }
    hand.forEach((id, i) => this.renderCard(id, 8 + i * (CARD.w + 6), y + 2, m.playable.has(id), () => m.onCard(id, m.playable.has(id))));
    const at = m.markCard ? hand.indexOf(m.markCard) : -1;
    if (at >= 0) mark = { x: 8 + at * (CARD.w + 6), y: y + 2, w: CARD.w, h: CARD.h };
    if (hand.length) y += CARD.h + 14;
    y = Math.max(y, m.hint ? hint.y + hint.height + 8 : 0);
    return this.renderButtons(m.groups, y, mark);
  }

  /** 지금 고를 것만: 안내 한두 줄과 단추 */
  private renderChoice(m: DockModel): number {
    const w = this.rect.w;
    if (!m.hint) return this.renderButtons(m.groups, 14, null);
    const hint = text(this.scene, w / 2, 14, m.hint, 20, '#ffd98a', { fontStyle: 'bold', align: 'center', wordWrap: { width: w - 32, useAdvancedWrap: true } }).setOrigin(0.5, 0);
    this.add(hint);
    return this.renderButtons(m.groups, 14 + hint.height + 10, null);
  }

  /** 행동 단추. 다 그린 아래쪽 끝을 돌려줌 */
  private renderButtons(groups: readonly MenuGroup[], top: number, mark: Rect | null): number {
    const w = this.rect.w;
    let y = top;
    const bottom = DOCK_MAX - 8;
    for (const g of groups) {
      if (g.buttons.length === 0) continue;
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
        const plain = g.buttons.length === 2 && g.buttons.every((b) => !b.odds && b.label.length <= 18);
        const cols = g.pair || plain || g.buttons.length > room || g.buttons.length >= 3 ? 2 : 1;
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
            // 발판 그림: 넓으면 첫 칸과 멈출 칸, 좁으면 멈출 칸만
            const pads = cols === 1 ? (b.tiles ?? []) : (b.tiles ?? []).slice(-1);
            if (pads.length) {
              const left = pads.length > 1 ? 178 : 92;
              if (pads.length > 1) c.add([tilePad(this.scene, pads[0], 40, h / 2 - 2, 25), text(this.scene, 83, h / 2 - 1, '▶', 18, '#ffffff', { stroke: '#1a1009', strokeThickness: 4 }).setOrigin(0.5)]);
              c.add(tilePad(this.scene, pads[pads.length - 1], left - 50, h / 2 - 2, 33));
              fitText((c.getAt(1) as GameObjects.Text).setOrigin(0, 0.5).setX(left), bw - left - 12);
              if (h > 60 && b.sub) c.add(fitText(text(this.scene, left, h - 22, b.sub, 18, '#ffffff', { fontStyle: '700', stroke: '#1a1009', strokeThickness: 3 }).setOrigin(0, 0.5), bw - left - 12, 15));
              this.add(c);
              if (b.mark) mark = { x, y, w: bw, h };
              return;
            }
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
    return y;
  }

  /** 말 칩: 초상, 이름, 서 있는 칸, 팀원별 게이지. pick = 북이 굴릴 말로 골랐는지 (고를 수 있을 때만) */
  private renderUnit(s: GameState, u: UnitState, x: number, y: number, w: number, onTap: () => void, pick?: 'on' | 'off'): void {
    const sc = this.scene;
    const h = 72;
    const color = playerColor(u.owner);
    const g = sc.add.graphics();
    if (pick === 'on') g.fillStyle(COLOR.goldN, 0.35).fillRoundedRect(x - 5, y - 5, w + 10, h + 10, 16);
    g.fillStyle(pick === 'on' ? 0x5a3a16 : 0x000000, pick === 'on' ? 1 : 0.42).fillRoundedRect(x, y, w, h, 12);
    g.lineStyle(pick === 'on' ? 3 : 1.5, pick === 'on' ? COLOR.goldN : COLOR.brass, pick === 'on' ? 1 : 0.6).strokeRoundedRect(x, y, w, h, 12);
    const bg = sc.add.rectangle(x, y, w, h, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    bg.on('pointerdown', onTap);
    this.add(g);
    this.add(bg);
    const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
    for (const o of chessmanFace(sc, lead.chessman, x + 6, y + 6, 60, color)) this.add(o);
    const status = [u.jail > 0 ? `감옥${u.jail}` : '', u.luck === 'high' ? '행운' : u.luck === 'low' ? '불운' : '', u.effects.length ? `효과${u.effects.length}` : ''].filter(Boolean).join('·');
    const name = `${personalName(chessman(lead.chessman).name)}${u.members.length > 1 ? ' 팀' : ''}`;
    const place = `${tilePlace(s, u.tile)}${status ? ` ${status}` : ''}`;
    // 좁은 칩은 이름 대신 서 있는 칸만 (얼굴로 알아봄)
    if (w >= 300) {
      this.add(fitText(text(sc, x + 72, y + 4, name, 20, COLOR.ink, { fontStyle: 'bold' }), w - 180, 17));
      const tail = pick === 'on' ? '굴릴 말' : pick === 'off' ? '눌러서 고르기' : `${place} ▸`;
      this.add(fitText(text(sc, x + w - 8, y + 6, tail, 17, pick === 'on' ? COLOR.gold : COLOR.muted, { fontStyle: pick ? 'bold' : 'normal' }).setOrigin(1, 0), 110, 14));
    } else this.add(fitText(text(sc, x + 72, y + 5, w >= 200 ? `${name} · ${place}` : place, 18, COLOR.ink, { fontStyle: 'bold' }), w - 80, 14));
    // 팀원별 게이지. 넓으면 자리 이름과 함께 나란히, 좁으면 가는 막대로 쌓음
    const n = u.members.length;
    const wide = w >= 300;
    const slotW = (w - 78) / n;
    u.members.forEach((m, i) => {
      const full = m.gauge >= GAUGE_FULL;
      const tone = full ? COLOR.goldN : 0xe0893a;
      const [gx, gy, bar, bh] = wide ? [x + 94 + i * slotW, y + 43, slotW - 30, 14] : [x + 72, y + 33 + i * 11, w - 82, 8];
      if (wide) this.add(text(sc, gx - 22, y + 37, SLOT_SHORT[m.slot], 18, COLOR.muted, { fontStyle: 'bold' }));
      const g = sc.add.graphics();
      g.fillStyle(0x000000, 0.75).fillRoundedRect(gx - 2, gy - 2, bar + 4, bh + 4, bh / 2 + 2);
      const fill = (bar * Math.min(GAUGE_FULL, m.gauge)) / GAUGE_FULL;
      if (fill > 0) {
        g.fillStyle(tone, 1).fillRoundedRect(gx, gy, Math.max(bh, fill), bh, bh / 2);
        g.fillStyle(0xffffff, 0.3).fillRoundedRect(gx + 3, gy + 2, Math.max(2, Math.max(bh, fill) - 6), Math.max(2, bh * 0.3), 2);
      }
      this.add(g);
    });
  }

  /**
   * 손패 카드 (단추와 같은 둥근 게임 느낌): 때(턴·전투 전·전투 후) 색 테두리, 위쪽 밝은 띠,
   * 가운데 그림 창(그림이 없으면 이름), 아래 때 이름표. 지금 쓸 수 있으면 금빛 테두리로 빛남
   */
  private renderCard(id: ItemId, x: number, y: number, playable: boolean, onTap: () => void, size: { w: number; h: number } = CARD): void {
    const sc = this.scene;
    const def = item(id);
    const { w: cw, h: ch } = size;
    const tiny = size !== CARD;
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
    const win = tiny ? { x: 5, y: 6, w: cw - 10, h: ch - 11 } : { x: 6, y: 8, w: cw - 12, h: ch - 36 };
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
      parts.push(text(sc, cw / 2, win.y + win.h / 2, def.name, tiny ? 14 : 17, '#ffffff', { fontStyle: '800', align: 'center', stroke: hex(edge), strokeThickness: 3, wordWrap: { width: win.w - 2, useAdvancedWrap: true } }).setOrigin(0.5));
    }
    // 아래 띠: 그림이 있으면 이름, 없으면 때
    const label = sc.textures.exists(key) ? def.name : TIMING_NAME[def.timing];
    if (!tiny) parts.push(fitText(text(sc, cw / 2, ch - 14, label, 17, '#ffffff', { fontStyle: '800', stroke: hex(edge), strokeThickness: 3 }).setOrigin(0.5), cw - 8, 12));
    const hit = sc.add.rectangle(0, 0, cw, ch, 0x000000, 0).setOrigin(0);
    parts.push(hit);
    const c = sc.add.container(x, y, parts).setAlpha(playable ? 1 : tiny ? 0.92 : 0.7);
    hit.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      c.y = y + 2;
      sc.time.delayedCall(110, () => (c.y = y));
      onTap();
    });
    this.add(c);
  }

  private add(o: GameObjects.GameObject): void {
    this.body.add(o);
  }
}
