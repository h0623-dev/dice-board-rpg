import { GameObjects, Scene } from 'phaser';
import { GAUGE_FULL, chessman, currentPlayer, item, playerDistance, unitsOf, type GameState, type ItemId, type UnitState } from '../../rules';
import { assetId } from '../assets';
import type { Rect } from '../layout';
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

export interface PanelModel {
  state: GameState;
  /** 내 유닛·손패를 보여 줄 플레이어 */
  viewer: number;
  humans: ReadonlySet<number>;
  hint: string;
  groups: MenuGroup[];
  /** 손패 카드를 눌렀을 때 (사용 확인 창 등). 없으면 설명만 */
  onCard: (id: ItemId, playable: boolean) => void;
  playable: ReadonlySet<ItemId>;
  onUnit: (unitId: string) => void;
}

const EFFECT_NAMES: Record<string, string> = { 'gale-boots': '질풍', truce: '휴전', collapse: '붕괴' };
const TIMING_COLOR = { turn: 0x2f5d50, 'pre-battle': 0x5a3d85, 'post-battle': 0x7a2e55 };

/**
 * 오른쪽 패널 (모바일 가로 화면, 손가락으로 누르기 좋은 크기)
 * 플레이어 진행도 → 내 체스맨(누르면 상세) → 손패 → 안내 → 행동 버튼
 */
export class SidePanel {
  private root: GameObjects.Container;

  constructor(
    private scene: Scene,
    private rect: Rect,
  ) {
    scene.add.rectangle(rect.x, rect.y, rect.w, rect.h, COLOR.panel).setOrigin(0).setStrokeStyle(1, COLOR.line);
    this.root = scene.add.container(rect.x, rect.y);
  }

  render(m: PanelModel): void {
    this.root.removeAll(true);
    const s = m.state;
    const w = this.rect.w;
    const now = s.pending.kind === 'over' ? null : currentPlayer(s);
    let y = 8;

    // 플레이어 진행도
    const rowH = s.players.length > 4 ? 28 : 36;
    for (const p of s.players) {
      const active = p.id === now;
      const color = PLAYER_COLORS[p.id % PLAYER_COLORS.length];
      this.add(this.scene.add.rectangle(8, y, w - 16, rowH - 4, active ? 0x2a3b52 : COLOR.panelDark).setOrigin(0).setStrokeStyle(active ? 2 : 0, COLOR.goldN));
      this.add(this.scene.add.rectangle(8, y, 8, rowH - 4, color).setOrigin(0));
      const who = m.humans.size > 0 && m.humans.size < s.players.length && m.humans.has(p.id) ? ' (나)' : '';
      const effects = p.effects.map((e) => `${EFFECT_NAMES[e.type]}${e.turns}`).join(' ');
      this.add(fitText(text(this.scene, 24, y + (rowH - 4) / 2, `${p.name}${who} ${effects}`, 18).setOrigin(0, 0.5), 170));
      this.add(text(this.scene, w - 16, y + (rowH - 4) / 2, `${playerDistance(s, p.id)}칸 · 승${p.battleWins} · 카드${p.hand.length}`, 16, COLOR.muted).setOrigin(1, 0.5));
      y += rowH;
    }
    y += 4;

    // 내 체스맨
    for (const u of unitsOf(s, m.viewer)) y = this.renderUnit(u, y, () => m.onUnit(u.id));
    y += 2;

    // 손패
    const viewer = s.players[m.viewer];
    viewer.hand.forEach((id, i) => this.renderCard(id, 8 + i * 76, y, m.playable.has(id), () => m.onCard(id, m.playable.has(id))));
    if (viewer.hand.length === 0) this.add(text(this.scene, 12, y + 40, '손패 없음', 16, COLOR.muted));
    y += 108;

    // 안내 + 행동
    const hint = text(this.scene, 10, y, m.hint, 17, COLOR.gold, { wordWrap: { width: w - 20, useAdvancedWrap: true } });
    this.add(hint);
    y += hint.height + 8;
    const bottom = this.rect.h - 8;
    for (const g of m.groups) {
      if (g.title) {
        this.add(text(this.scene, 10, y, g.title, 15, COLOR.muted));
        y += 22;
      }
      if (g.compact) {
        let x = 8;
        for (const b of g.buttons) {
          const bw = Math.max(58, b.label.length * 15 + 20);
          if (x + bw > w - 8) {
            x = 8;
            y += 50;
          }
          this.add(button(this.scene, x, y, b.label, b.onClick, { w: bw, h: 44, color: b.color, align: 'center', size: 18 }));
          x += bw + 6;
        }
        y += 52;
      } else {
        // 넓은 버튼, 공간이 모자라면 두 줄로
        const room = Math.floor((bottom - y + 6) / 58);
        const cols = g.buttons.length > room ? 2 : 1;
        const bw = cols === 2 ? (w - 22) / 2 : w - 16;
        g.buttons.forEach((b, i) => {
          const [col, row] = [i % cols, Math.floor(i / cols)];
          this.add(button(this.scene, 8 + col * (bw + 6), y + row * 58, b.label, b.onClick, { w: bw, h: 52, color: b.color, size: cols === 2 ? 17 : 19 }));
        });
        y += Math.ceil(g.buttons.length / cols) * 58;
      }
    }
  }

  private renderUnit(u: UnitState, y: number, onTap: () => void): number {
    const sc = this.scene;
    const w = this.rect.w;
    const h = 60;
    const color = PLAYER_COLORS[u.owner % PLAYER_COLORS.length];
    const bg = sc.add.rectangle(8, y, w - 16, h - 4, COLOR.panelDark).setOrigin(0).setInteractive({ useHandCursor: true });
    bg.on('pointerdown', onTap);
    this.add(bg);
    const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
    for (const o of chessmanFace(sc, lead.chessman, 12, y + 4, 48, color)) this.add(o);
    const status = [u.jail > 0 ? `감옥 ${u.jail}` : '', u.luck === 'high' ? '행운' : u.luck === 'low' ? '불운' : '', u.effects.length ? `효과 ${u.effects.length}` : ''].filter(Boolean).join(' · ');
    const name = `${personalName(chessman(lead.chessman).name)}${u.members.length > 1 ? ' 팀' : ''}`;
    this.add(text(sc, 68, y + 4, name, 18, COLOR.ink, { fontStyle: 'bold' }));
    this.add(fitText(text(sc, w - 14, y + 6, `${u.tile}${status ? ` · ${status}` : ''}  ▸`, 15, COLOR.muted).setOrigin(1, 0), w - 200));
    u.members.forEach((m, i) => {
      const x = 68 + i * 104;
      const full = m.gauge >= GAUGE_FULL;
      this.add(text(sc, x, y + 31, SLOT_SHORT[m.slot], 15, COLOR.muted));
      this.add(sc.add.rectangle(x + 20, y + 34, 72, 12, 0x0e141d).setOrigin(0).setStrokeStyle(1, COLOR.line));
      this.add(sc.add.rectangle(x + 20, y + 34, (72 * m.gauge) / GAUGE_FULL, 12, full ? COLOR.goldN : 0x48cae4).setOrigin(0));
    });
    return y + h;
  }

  private renderCard(id: ItemId, x: number, y: number, playable: boolean, onTap: () => void): void {
    const def = item(id);
    const [cw, ch] = [72, 102];
    const key = assetId.item(id);
    const parts: GameObjects.GameObject[] = [];
    if (this.scene.textures.exists(key)) {
      parts.push(this.scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(cw, ch));
    } else {
      parts.push(this.scene.add.rectangle(0, 0, cw, ch, TIMING_COLOR[def.timing]).setOrigin(0));
      parts.push(text(this.scene, cw / 2, ch / 2 - 8, def.name, 15, '#ffffff', { align: 'center', wordWrap: { width: cw - 8, useAdvancedWrap: true } }).setOrigin(0.5));
      parts.push(text(this.scene, cw / 2, ch - 10, def.timing === 'turn' ? '턴' : def.timing === 'pre-battle' ? '전투 전' : '전투 후', 12, '#d8d8d8').setOrigin(0.5));
    }
    const frame = this.scene.add.rectangle(0, 0, cw, ch).setOrigin(0).setStrokeStyle(playable ? 4 : 1, playable ? COLOR.goldN : 0x0e141d);
    parts.push(frame);
    frame.setInteractive({ useHandCursor: true }).on('pointerdown', onTap);
    this.add(this.scene.add.container(x, y, parts).setAlpha(playable ? 1 : 0.75));
  }

  private add(o: GameObjects.GameObject): void {
    this.root.add(o);
  }
}
