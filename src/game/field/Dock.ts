import { GameObjects, Scene } from 'phaser';
import { GAUGE_FULL, chessman, item, unitsOf, type GameState, type ItemId, type UnitState } from '../../rules';
import { assetId } from '../assets';
import type { Rect } from '../layout';
import { parchment } from '../chrome';
import { chessmanFace } from '../portrait';
import { COLOR, PLAYER_COLORS, SLOT_SHORT, button, fitText, personalName, text } from '../theme';

export interface MenuButton {
  label: string;
  onClick: () => void;
  color?: number;
}

/** 버튼 묶음 (칸 수·대상 고르기는 작은 버튼 여러 개) */
export interface MenuGroup {
  title?: string;
  compact?: boolean;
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
  onUnit: (unitId: string) => void;
}

const TIMING_COLOR = { turn: 0x3c6b4a, 'pre-battle': 0x2f4a7a, 'post-battle': 0x8c2f24 };
const CARD = { w: 80, h: 108 };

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
    const w = this.rect.w;
    let y = 10;

    // 내 체스맨: 두 개씩 한 줄
    const units = unitsOf(s, m.viewer);
    const uw = (w - 24) / 2;
    units.forEach((u, i) => this.renderUnit(u, 8 + (i % 2) * (uw + 8), y + Math.floor(i / 2) * 76, uw, () => m.onUnit(u.id)));
    y += Math.max(1, Math.ceil(units.length / 2)) * 76 + 2;

    // 손패 (최대 5장) + 오른쪽에 안내
    const viewer = s.players[m.viewer];
    viewer.hand.forEach((id, i) => this.renderCard(id, 8 + i * (CARD.w + 6), y, m.playable.has(id), () => m.onCard(id, m.playable.has(id))));
    const handW = viewer.hand.length ? viewer.hand.length * (CARD.w + 6) + 6 : 0;
    if (!viewer.hand.length) this.add(text(this.scene, 12, y + 4, '손패 없음', 18, COLOR.paperMuted));
    const hintX = Math.max(handW + 8, viewer.hand.length ? 0 : 110);
    const hintW = w - hintX - 12;
    const hint = text(this.scene, hintX, y + 2, m.hint, 19, COLOR.paperAccent, { wordWrap: { width: hintW, useAdvancedWrap: true } });
    this.add(hint);
    y += Math.max(viewer.hand.length ? CARD.h : 30, hint.height) + 10;

    // 행동 단추
    const bottom = this.rect.h - 10;
    for (const g of m.groups) {
      if (g.title) {
        this.add(text(this.scene, 10, y, g.title, 18, COLOR.paperMuted, { fontStyle: 'bold' }));
        y += 22;
      }
      if (g.compact) {
        let x = 8;
        for (const b of g.buttons) {
          const bw = Math.max(72, b.label.length * 19 + 28);
          if (x + bw > w - 8) {
            x = 8;
            y += 62;
          }
          this.add(button(this.scene, x, y, b.label, b.onClick, { w: bw, h: 56, color: b.color, align: 'center', size: 21 }));
          x += bw + 6;
        }
        y += 64;
      } else {
        // 넓은 단추. 자리가 모자라거나 3개 이상이면 두 칸씩
        const room = Math.max(1, Math.floor((bottom - y + 6) / 66));
        const cols = g.buttons.length > room || g.buttons.length >= 3 ? 2 : 1;
        const bw = cols === 2 ? (w - 22) / 2 : w - 16;
        g.buttons.forEach((b, i) => {
          const [col, row] = [i % cols, Math.floor(i / cols)];
          this.add(button(this.scene, 8 + col * (bw + 6), y + row * 66, b.label, b.onClick, { w: bw, h: 60, color: b.color, size: cols === 2 ? 20 : 22, align: cols === 2 ? 'center' : 'left' }));
        });
        y += Math.ceil(g.buttons.length / cols) * 66;
      }
    }
  }

  private renderUnit(u: UnitState, x: number, y: number, w: number, onTap: () => void): void {
    const sc = this.scene;
    const h = 70;
    const color = PLAYER_COLORS[u.owner % PLAYER_COLORS.length];
    const bg = sc.add.rectangle(x, y, w, h, COLOR.paperDark).setOrigin(0).setStrokeStyle(2, COLOR.brass).setInteractive({ useHandCursor: true });
    bg.on('pointerdown', onTap);
    this.add(bg);
    const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
    for (const o of chessmanFace(sc, lead.chessman, x + 5, y + 5, 60, color)) this.add(o);
    const status = [u.jail > 0 ? `감옥${u.jail}` : '', u.luck === 'high' ? '행운' : u.luck === 'low' ? '불운' : '', u.effects.length ? `효과${u.effects.length}` : ''].filter(Boolean).join('·');
    const name = `${personalName(chessman(lead.chessman).name)}${u.members.length > 1 ? ' 팀' : ''}`;
    this.add(fitText(text(sc, x + 72, y + 4, name, 20, COLOR.paperInk, { fontStyle: 'bold' }), w - 170, 17));
    this.add(fitText(text(sc, x + w - 8, y + 6, `${u.tile}${status ? ` ${status}` : ''} ▸`, 17, COLOR.paperMuted).setOrigin(1, 0), 100, 14));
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

  private renderCard(id: ItemId, x: number, y: number, playable: boolean, onTap: () => void): void {
    const def = item(id);
    const { w: cw, h: ch } = CARD;
    const key = assetId.item(id);
    const parts: GameObjects.GameObject[] = [];
    if (this.scene.textures.exists(key)) {
      parts.push(this.scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(cw, ch));
    } else {
      parts.push(this.scene.add.rectangle(0, 0, cw, ch, TIMING_COLOR[def.timing]).setOrigin(0));
      parts.push(text(this.scene, cw / 2, ch / 2 - 8, def.name, 17, '#ffffff', { align: 'center', wordWrap: { width: cw - 8, useAdvancedWrap: true } }).setOrigin(0.5));
      parts.push(text(this.scene, cw / 2, ch - 10, def.timing === 'turn' ? '턴' : def.timing === 'pre-battle' ? '전투 전' : '전투 후', 15, '#d8d8d8').setOrigin(0.5));
    }
    const frame = this.scene.add.rectangle(0, 0, cw, ch).setOrigin(0).setStrokeStyle(playable ? 4 : 2, playable ? COLOR.goldN : 0x5a3a22);
    parts.push(frame);
    frame.setInteractive({ useHandCursor: true }).on('pointerdown', onTap);
    this.add(this.scene.add.container(x, y, parts).setAlpha(playable ? 1 : 0.75));
  }

  private add(o: GameObjects.GameObject): void {
    this.root.add(o);
  }
}
