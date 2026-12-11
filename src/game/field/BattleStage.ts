import { GameObjects, Scene } from 'phaser';
import type { BattleRoll, SideRoll } from '../../rules';
import { assetId } from '../assets';
import { faceTexture } from '../portrait';
import { COLOR, fitText, text } from '../theme';
import type { BoardView } from './BoardView';

export interface Fighter {
  name: string;
  /** 플레이어 색 (수문장이면 진홍) */
  color: number;
  /** 유닛이면 팀원 전원 (roller = 이번 전투에서 주사위를 굴리는 체스맨) */
  members: { chessman: string; roller: boolean }[];
  /** 수문장 그림 키 (유닛이면 null) */
  keeper: string | null;
  /** 그림이 없을 때 쓸 이름과 속성 색 */
  short: string;
  attrColor: number;
}

const SIDE_X = 200;
const PLATFORM_Y = -36;
const PLATFORM_R = 88;
const PILLAR = 64;
const DIE = 40;

/** 주사위 눈 위치 (-1~1) */
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/**
 * 맵 위 전투 무대 (원작처럼 판 위에서 싸움):
 * 싸우는 칸 근처로 카메라가 가고, 양쪽 발판이 솟아올라 팀원들이 서고, 가운데 VS, 위에 큰 최종값, 아래에서 주사위가 구름.
 */
export class BattleStage {
  private root: GameObjects.Container;
  private totals!: GameObjects.Text;
  private message!: GameObjects.Text;
  private result!: GameObjects.Text;
  private dice: GameObjects.Container[] = [];
  private details: GameObjects.Text[] = [];
  open = false;

  constructor(
    private scene: Scene,
    private board: BoardView,
  ) {
    this.root = scene.add.container(0, 0).setVisible(false);
    board.stageLayer.add(this.root);
  }

  /** at = 싸우는 칸의 월드 좌표 */
  show(attacker: Fighter, defender: Fighter, title: string, at: { x: number; y: number }): void {
    this.root.removeAll(true);
    this.dice = [];
    this.details = [];
    const c = this.board.stageCenter(at.x, at.y);
    this.board.focusWorld(c.x, c.y);
    this.board.setMinimapVisible(false);
    this.root.setPosition(c.x, c.y).setVisible(true).setAlpha(1);

    const dim = this.scene.add.rectangle(0, 0, this.board.area.w + 40, this.board.area.h + 40, 0x05080d, 0.42).setInteractive();
    this.root.add(dim);
    this.root.add(fitText(text(this.scene, 0, -262, title, 19, COLOR.gold, { fontStyle: 'bold', backgroundColor: '#0e141dcc', padding: { x: 10, y: 4 } }).setOrigin(0.5), this.board.area.w - 60));
    this.root.add(text(this.scene, 0, -224, '전 투', 26, '#ffd6a5', { fontStyle: 'bold', stroke: '#3a0a06', strokeThickness: 6 }).setOrigin(0.5));
    this.totals = text(this.scene, 0, -168, '? : ?', 66, COLOR.gold, { fontStyle: 'bold', stroke: '#2a1a06', strokeThickness: 8 }).setOrigin(0.5);
    this.root.add(this.totals);

    this.platform(attacker, -SIDE_X, '공격', 0);
    this.platform(defender, SIDE_X, '방어', 120);

    const vs = text(this.scene, 0, PLATFORM_Y - 10, 'VS', 54, '#ff5a5f', { fontStyle: 'bold italic', stroke: '#2a0a06', strokeThickness: 7 }).setOrigin(0.5).setScale(0.2);
    this.root.add(vs);
    this.scene.tweens.add({ targets: vs, scale: 1, duration: 260, delay: 260, ease: 'Back.easeOut' });

    this.message = text(this.scene, 0, 44, '', 16, COLOR.ink, { align: 'center', wordWrap: { width: 150, useAdvancedWrap: true } }).setOrigin(0.5, 0);
    this.result = text(this.scene, 0, 270, '', 21, '#ffffff', { fontStyle: 'bold', align: 'center', backgroundColor: '#0e141dcc', padding: { x: 12, y: 6 }, wordWrap: { width: 620, useAdvancedWrap: true } }).setOrigin(0.5);
    this.result.setVisible(false);
    this.root.add([this.message, this.result]);
    this.open = true;
  }

  /** 솟아오르는 발판 + 그 위에 선 팀원(또는 수문장) + 이름띠 */
  private platform(f: Fighter, x: number, role: string, delay: number): void {
    const box = this.scene.add.container(x, 0);
    const g = this.scene.add.graphics();
    const ry = PLATFORM_R * 0.62;
    const hexAt = (dy: number, r = PLATFORM_R) => [0, 60, 120, 180, 240, 300].map((d) => ({ x: r * Math.cos((d * Math.PI) / 180), y: PLATFORM_Y + dy + r * 0.62 * Math.sin((d * Math.PI) / 180) }));
    const top = hexAt(0);
    const lower = [top[0], top[1], top[2], top[3]];
    const side = [...lower, ...lower.map((p) => ({ x: p.x, y: p.y + PILLAR })).reverse()];
    g.fillStyle(0x000000, 0.35).fillEllipse(6, PLATFORM_Y + PILLAR + ry * 0.6, PLATFORM_R * 2.1, ry * 1.4);
    g.fillStyle(0x3c4636, 1).fillPoints(side, true);
    g.lineStyle(3, 0x1a1410, 1).strokePoints(side, true);
    g.fillStyle(0x6b7a5a, 1).fillPoints(top, true);
    g.lineStyle(5, f.color, 1).strokePoints(hexAt(0, PLATFORM_R * 0.86), true);
    g.lineStyle(3, 0x1a1410, 1).strokePoints(top, true);
    box.add(g);
    box.add(this.fighters(f));
    const label = fitText(text(this.scene, 0, PLATFORM_Y + ry + PILLAR + 20, `${role} · ${f.name}`, 17, '#ffffff', { fontStyle: 'bold', backgroundColor: '#' + f.color.toString(16).padStart(6, '0'), padding: { x: 10, y: 4 } }).setOrigin(0.5), 260);
    box.add(label);
    this.root.add(box);
    box.setAlpha(0).setY(70);
    this.scene.tweens.add({ targets: box, y: 0, alpha: 1, duration: 320, delay, ease: 'Back.easeOut' });
  }

  private fighters(f: Fighter): GameObjects.GameObject[] {
    const out: GameObjects.GameObject[] = [];
    if (f.keeper && this.scene.textures.exists(f.keeper)) {
      const img = this.scene.add.image(0, PLATFORM_Y + 8, f.keeper).setOrigin(0.5, 0.92);
      img.setScale(150 / img.height);
      return [img];
    }
    if (f.members.length === 0) {
      const r = 46;
      out.push(this.scene.add.polygon(0, PLATFORM_Y - 60, [r, 0, 2 * r, r, r, 2 * r, 0, r], f.attrColor).setStrokeStyle(4, 0x2a0a06));
      out.push(text(this.scene, 0, PLATFORM_Y - 60, f.short.slice(0, 2), 26, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      return out;
    }
    const roller = f.members.find((m) => m.roller) ?? f.members[0];
    const others = f.members.filter((m) => m !== roller);
    const spots = others.length === 2 ? [{ x: -46, y: -14 }, { x: 46, y: -14 }] : [{ x: 40, y: -12 }];
    others.forEach((m, i) => out.push(...this.figure(m.chessman, spots[i].x, PLATFORM_Y + spots[i].y, 112, 0.75)));
    out.push(...this.figure(roller.chessman, 0, PLATFORM_Y + 12, 150, 1));
    return out;
  }

  private figure(id: string, x: number, y: number, h: number, alpha: number): GameObjects.GameObject[] {
    const key = assetId.piece(id);
    if (this.scene.textures.exists(key)) {
      const img = this.scene.add.image(x, y, key).setOrigin(0.5, 0.92).setAlpha(alpha);
      img.setScale(h / img.height);
      return [img];
    }
    const face = faceTexture(this.scene, id);
    const r = h * 0.28;
    const out: GameObjects.GameObject[] = [this.scene.add.circle(x, y - h * 0.45, r + 3, 0x0e141d)];
    if (face) out.push(this.scene.add.image(x, y - h * 0.45, face).setDisplaySize(r * 2, r * 2).setAlpha(alpha));
    return out;
  }

  /** 주사위 눈이 잠깐 돌다가 멈춘 뒤 최종값 표시 */
  async roll(r: BattleRoll, speed: number): Promise<void> {
    this.clearDice();
    this.drawDice(r.attacker, -SIDE_X, true);
    this.drawDice(r.defender, SIDE_X, true);
    const flips = Math.max(3, Math.round(9 / speed));
    for (let i = 0; i < flips; i++) {
      for (const d of this.dice) {
        d.setData('face', 1 + Math.floor(Math.random() * 6));
        this.paintDie(d, d.getData('face') as number, false);
        d.setAngle(Math.random() * 24 - 12);
      }
      await this.wait(60);
    }
    this.update(r);
  }

  update(r: BattleRoll): void {
    this.clearDice();
    this.drawDice(r.attacker, -SIDE_X, false);
    this.drawDice(r.defender, SIDE_X, false);
    this.totals.setText(`${r.attacker.total} : ${r.defender.total}`);
    this.scene.tweens.add({ targets: this.totals, scale: { from: 1.25, to: 1 }, duration: 220, ease: 'Back.easeOut' });
  }

  private clearDice(): void {
    for (const d of [...this.dice, ...this.details]) d.destroy();
    this.dice = [];
    this.details = [];
  }

  private drawDice(side: SideRoll, cx: number, rolling: boolean): void {
    const gap = 8;
    const perRow = 5;
    const y0 = 150;
    side.dice.forEach((v, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, side.dice.length - row * perRow);
      const x = cx + ((i % perRow) - (inRow - 1) / 2) * (DIE + gap);
      const removed = !rolling && side.removed.includes(i);
      const d = this.scene.add.container(x, y0 + row * (DIE + gap)).setAlpha(removed ? 0.3 : 1);
      this.paintDie(d, v, removed);
      this.root.add(d);
      this.dice.push(d);
    });
    if (rolling) return;
    const parts = [`주사위 ${side.dice.filter((_, i) => !side.removed.includes(i)).reduce((a, b) => a + b, 0)}`];
    if (side.intellect) parts.push(`지력 ${side.intellect}`);
    if (side.attribute) parts.push(`속성 ${side.attribute > 0 ? '+' : ''}${side.attribute}`);
    if (side.flat) parts.push(`+${side.flat}`);
    if (side.fixed !== null) parts.splice(0, parts.length, `고정 ${side.fixed}`);
    const rows = Math.ceil(side.dice.length / perRow);
    const detail = text(this.scene, cx, y0 + rows * (DIE + gap) - 18, parts.join(' · '), 16, '#e8eef5', { backgroundColor: '#0e141daa', padding: { x: 6, y: 2 } }).setOrigin(0.5, 0);
    this.root.add(detail);
    this.details.push(detail);
  }

  /** 하얀 주사위에 눈 (1은 빨간 큰 눈) */
  private paintDie(d: GameObjects.Container, v: number, removed: boolean): void {
    d.removeAll(true);
    const g = this.scene.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRoundedRect(-DIE / 2 + 3, -DIE / 2 + 4, DIE, DIE, 8);
    g.fillStyle(0xf8f4ea, 1).fillRoundedRect(-DIE / 2, -DIE / 2, DIE, DIE, 8);
    g.lineStyle(2, 0x1a1416, 1).strokeRoundedRect(-DIE / 2, -DIE / 2, DIE, DIE, 8);
    const face = Math.min(6, Math.max(1, v));
    for (const [px, py] of PIPS[face]) {
      g.fillStyle(face === 1 ? 0xd62839 : 0x1a1416, 1).fillCircle(px * DIE * 0.27, py * DIE * 0.27, face === 1 ? 6.5 : 4.2);
    }
    d.add(g);
    if (v > 6) d.add(text(this.scene, 0, 0, String(v), 18, '#1a1416', { fontStyle: 'bold' }).setOrigin(0.5));
    if (removed) d.add(this.scene.add.line(0, 0, -DIE / 2, DIE / 2, DIE / 2, -DIE / 2, 0xd62839).setLineWidth(3));
  }

  say(value: string): void {
    this.message.setText(value);
  }

  finish(value: string): void {
    this.result.setText(value).setVisible(true);
  }

  close(): void {
    this.open = false;
    this.board.setMinimapVisible(true);
    this.scene.tweens.add({ targets: this.root, alpha: 0, duration: 200, onComplete: () => this.root.setVisible(false).removeAll(true) });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((r) => this.scene.time.delayedCall(ms, r));
  }
}
