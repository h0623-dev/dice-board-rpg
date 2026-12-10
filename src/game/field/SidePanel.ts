import { GameObjects, Scene } from 'phaser';
import {
  ATTRIBUTE_NAMES,
  GAUGE_FULL,
  chessman,
  currentPlayer,
  item,
  playerDistance,
  unitsOf,
  type GameState,
  type ItemId,
  type UnitState,
} from '../../rules';
import { assetId } from '../assets';
import type { Rect } from '../layout';
import { COLOR, PLAYER_COLORS, SLOT_SHORT, button, personalName, text } from '../theme';

export interface MenuButton {
  label: string;
  onClick: () => void;
  color?: number;
}

/** 버튼 묶음 (어빌리티 칸 수, 아이템 대상 등은 작은 버튼으로 한 줄에 여러 개) */
export interface MenuGroup {
  title?: string;
  compact?: boolean;
  buttons: MenuButton[];
}

export interface PanelModel {
  state: GameState;
  /** 내 유닛·손패를 보여 줄 플레이어 */
  viewer: number;
  humans: ReadonlySet<number>;
  hint: string;
  groups: MenuGroup[];
  /** 지금 낼 수 있는 손패 카드 → 눌렀을 때 */
  playable: ReadonlyMap<ItemId, () => void>;
}

const EFFECT_NAMES: Record<string, string> = { 'gale-boots': '질풍', truce: '휴전', collapse: '붕괴' };
const TIMING_COLOR = { turn: 0x2f5d50, 'pre-battle': 0x5a3d85, 'post-battle': 0x7a2e55 };

/** 오른쪽 패널: 턴 배너, 플레이어 목록, 내 유닛, 손패, 행동 버튼 */
export class SidePanel {
  private root: GameObjects.Container;
  private tip: GameObjects.Text;

  constructor(
    private scene: Scene,
    private rect: Rect,
  ) {
    scene.add.rectangle(rect.x, rect.y, rect.w, rect.h, COLOR.panel).setOrigin(0).setStrokeStyle(1, COLOR.line);
    this.root = scene.add.container(rect.x, rect.y);
    this.tip = text(scene, 0, 0, '', 12, COLOR.ink, { backgroundColor: '#0e141d', padding: { x: 6, y: 4 }, wordWrap: { width: 260 } }).setDepth(1000).setVisible(false);
  }

  render(m: PanelModel): void {
    this.root.removeAll(true);
    const s = m.state;
    const w = this.rect.w;
    let y = 10;

    // 턴 배너
    const now = s.pending.kind === 'over' ? null : currentPlayer(s);
    const banner = now === null ? '게임 끝' : `${s.turn.number}턴 · ${s.turn.round}바퀴 — ${s.players[now].name}의 차례`;
    this.add(this.scene.add.rectangle(8, y, w - 16, 30, now === null ? 0x6b5a1e : PLAYER_COLORS[now % PLAYER_COLORS.length]).setOrigin(0));
    this.add(text(this.scene, 16, y + 15, banner, 15, '#ffffff', { fontStyle: 'bold' }).setOrigin(0, 0.5));
    y += 38;

    // 플레이어 목록
    for (const p of s.players) {
      const active = p.id === now;
      const row = this.scene.add.rectangle(8, y, w - 16, 24, active ? 0x2a3b52 : COLOR.panelDark).setOrigin(0);
      if (active) row.setStrokeStyle(1, COLOR.goldN);
      this.add(row);
      this.add(this.scene.add.rectangle(14, y + 6, 12, 12, PLAYER_COLORS[p.id % PLAYER_COLORS.length]).setOrigin(0));
      const who = m.humans.size > 0 && m.humans.size < s.players.length ? (m.humans.has(p.id) ? ' (나)' : ' (봇)') : '';
      this.add(text(this.scene, 32, y + 12, `${p.name}${who}`, 13).setOrigin(0, 0.5));
      const effects = p.effects.map((e) => `${EFFECT_NAMES[e.type]}${e.turns}`).join(' ');
      const dist = playerDistance(s, p.id);
      this.add(text(this.scene, 128, y + 12, `남은 ${dist}칸 · 승 ${p.battleWins} · 카드 ${p.hand.length}${p.sageRings ? ` · 반지 ${p.sageRings}` : ''} ${effects}`, 11, COLOR.muted).setOrigin(0, 0.5));
      y += 27;
    }
    this.add(text(this.scene, 12, y + 2, `맵 속성: ${ATTRIBUTE_NAMES[s.attribute]}`, 12, COLOR.gold));
    y += 22;

    // 내 유닛
    const viewer = s.players[m.viewer];
    this.add(text(this.scene, 12, y, `${viewer.name}의 체스맨`, 13, COLOR.muted));
    y += 20;
    for (const u of unitsOf(s, m.viewer)) y = this.renderUnit(u, y);
    y += 4;

    // 손패
    this.add(text(this.scene, 12, y, `손패 ${viewer.hand.length}/5`, 13, COLOR.muted));
    y += 18;
    viewer.hand.forEach((id, i) => this.renderCard(id, 12 + i * 70, y, m.playable.get(id)));
    y += 96;

    // 안내 + 행동
    const hint = text(this.scene, 12, y, m.hint, 13, COLOR.gold, { wordWrap: { width: w - 24, useAdvancedWrap: true } });
    this.add(hint);
    y += hint.height + 8;
    for (const g of m.groups) {
      if (g.title) {
        this.add(text(this.scene, 12, y + 2, g.title, 12, COLOR.muted));
        y += 18;
      }
      if (g.compact) {
        let x = 12;
        for (const b of g.buttons) {
          const bw = Math.max(34, b.label.length * 9 + 14);
          if (x + bw > w - 10) {
            x = 12;
            y += 28;
          }
          this.add(button(this.scene, x, y, b.label, b.onClick, { w: bw, h: 24, color: b.color, align: 'center', size: 12 }));
          x += bw + 5;
        }
        y += 30;
      } else {
        for (const b of g.buttons) {
          this.add(button(this.scene, 12, y, b.label, b.onClick, { w: w - 24, h: 26, color: b.color }));
          y += 30;
        }
      }
    }
  }

  private renderUnit(u: UnitState, y: number): number {
    const s0 = this.scene;
    const status = [u.jail > 0 ? `감옥 ${u.jail}턴` : '', u.luck === 'high' ? '행운' : u.luck === 'low' ? '불운' : ''].filter(Boolean).join(' · ');
    this.add(text(s0, 14, y, `▸ ${u.tile}${status ? ` · ${status}` : ''}${u.effects.length ? ` · 효과 ${u.effects.length}` : ''}`, 11, COLOR.muted));
    y += 15;
    for (const m of u.members) {
      const def = chessman(m.chessman);
      this.add(text(s0, 22, y, `[${SLOT_SHORT[m.slot]}] ${personalName(def.name)}`, 12));
      this.add(text(s0, 110, y + 1, `이${def.move} 공${def.attack} 방${def.defense} 지${def.intellect}`, 11, COLOR.muted));
      const full = m.gauge >= GAUGE_FULL;
      this.add(s0.add.rectangle(230, y + 3, 80, 10, 0x0e141d).setOrigin(0).setStrokeStyle(1, COLOR.line));
      this.add(s0.add.rectangle(230, y + 3, (80 * m.gauge) / GAUGE_FULL, 10, full ? COLOR.goldN : 0x48cae4).setOrigin(0));
      this.add(text(s0, 316, y, `${m.gauge}%`, 11, full ? COLOR.gold : COLOR.muted));
      y += 16;
    }
    return y + 3;
  }

  private renderCard(id: ItemId, x: number, y: number, onPlay: (() => void) | undefined): void {
    const def = item(id);
    const [cw, ch] = [64, 90];
    const key = assetId.item(id);
    const parts: GameObjects.GameObject[] = [];
    if (this.scene.textures.exists(key)) {
      parts.push(this.scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(cw, ch));
    } else {
      parts.push(this.scene.add.rectangle(0, 0, cw, ch, TIMING_COLOR[def.timing]).setOrigin(0));
      parts.push(text(this.scene, cw / 2, ch / 2 - 6, def.name, 11, '#ffffff', { align: 'center', wordWrap: { width: cw - 8, useAdvancedWrap: true } }).setOrigin(0.5));
      parts.push(text(this.scene, cw / 2, ch - 8, def.timing === 'turn' ? '턴' : def.timing === 'pre-battle' ? '전투 전' : '전투 후', 9, '#d8d8d8').setOrigin(0.5));
    }
    const frame = this.scene.add.rectangle(0, 0, cw, ch).setOrigin(0).setStrokeStyle(onPlay ? 3 : 1, onPlay ? COLOR.goldN : 0x0e141d);
    parts.push(frame);
    const card = this.scene.add.container(x, y, parts);
    if (!onPlay) card.setAlpha(0.8);
    frame.setInteractive({ useHandCursor: Boolean(onPlay) });
    frame.on('pointerover', () => this.showTip(`${def.name} — ${def.summary}`, this.rect.x + x, this.rect.y + y - 6));
    frame.on('pointerout', () => this.tip.setVisible(false));
    if (onPlay) frame.on('pointerdown', () => (this.tip.setVisible(false), onPlay()));
    this.add(card);
  }

  private showTip(value: string, x: number, y: number): void {
    this.tip.setText(value).setVisible(true);
    this.tip.setPosition(Math.min(x, this.scene.scale.width - this.tip.width - 6), y - this.tip.height);
  }

  private add(o: GameObjects.GameObject): void {
    this.root.add(o);
  }
}

