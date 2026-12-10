import { GameObjects, Scene } from 'phaser';
import type { BattleRoll, SideRoll } from '../../rules';
import { COLOR, text } from '../theme';

export interface Fighter {
  name: string;
  /** 플레이어 색 (수문장이면 진홍) */
  color: number;
  /** 카드 일러스트·수문장 그림 키 (없으면 플레이스홀더) */
  portrait: string | null;
  /** 플레이스홀더 칸에 쓸 이름과 속성 색 */
  short: string;
  attrColor: number;
}

const W = 640;
const H = 340;

/** 전투 창: 양측 그림, 주사위가 굴러가다 멈춤, 큰 최종값 */
export class BattleOverlay {
  private root: GameObjects.Container;
  private body: GameObjects.Container;
  private totals!: GameObjects.Text;
  private message!: GameObjects.Text;
  private result!: GameObjects.Text;
  private dice: GameObjects.Container[] = [];
  private details: GameObjects.Text[] = [];
  open = false;

  constructor(
    private scene: Scene,
    x: number,
    y: number,
  ) {
    const bg = scene.add.rectangle(0, 0, W, H, 0x10161f, 0.95).setStrokeStyle(3, COLOR.goldN).setInteractive();
    this.body = scene.add.container(0, 0);
    this.root = scene.add.container(x, y, [bg, this.body]).setDepth(500).setVisible(false);
  }

  show(attacker: Fighter, defender: Fighter, title: string): void {
    this.body.removeAll(true);
    this.dice = [];
    this.details = [];
    this.body.add(text(this.scene, 0, -H / 2 + 22, title, 17, COLOR.gold, { fontStyle: 'bold', align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5));
    this.fighter(attacker, -225, '공격');
    this.fighter(defender, 225, '방어');
    this.totals = text(this.scene, 0, -38, '? : ?', 60, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5);
    this.message = text(this.scene, 0, 30, '', 13, COLOR.ink, { align: 'center', wordWrap: { width: 300 } }).setOrigin(0.5, 0);
    this.result = text(this.scene, 0, H / 2 - 26, '', 18, '#ffffff', { fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
    this.body.add([this.totals, this.message, this.result]);
    this.root.setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: this.root, alpha: 1, duration: 160 });
    this.open = true;
  }

  private fighter(f: Fighter, x: number, role: string): void {
    const [pw, ph] = [118, 150];
    const top = -H / 2 + 46;
    if (f.portrait && this.scene.textures.exists(f.portrait)) {
      const img = this.scene.add.image(x, top, f.portrait).setOrigin(0.5, 0);
      img.setScale(Math.min(pw / img.width, ph / img.height));
      this.body.add(img);
    } else {
      this.body.add(this.scene.add.rectangle(x, top, pw, ph, f.attrColor).setOrigin(0.5, 0).setStrokeStyle(3, f.color));
      this.body.add(text(this.scene, x, top + ph / 2, f.short, 20, '#ffffff', { fontStyle: 'bold', align: 'center', wordWrap: { width: pw - 10 } }).setOrigin(0.5));
    }
    this.body.add(this.scene.add.rectangle(x, top + ph + 4, pw + 30, 22, f.color).setOrigin(0.5, 0));
    this.body.add(text(this.scene, x, top + ph + 15, `${role} · ${f.name}`, 12, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
  }

  /** 주사위 눈이 잠깐 돌다가 멈춘 뒤 최종값 표시 */
  async roll(r: BattleRoll, speed: number): Promise<void> {
    this.drawDice(r.attacker, -225, true);
    this.drawDice(r.defender, 225, true);
    const flips = Math.max(3, Math.round(9 / speed));
    for (let i = 0; i < flips; i++) {
      for (const d of this.dice) (d.getAt(1) as GameObjects.Text).setText(String(1 + Math.floor(Math.random() * 6)));
      await this.wait(55);
    }
    this.update(r);
  }

  update(r: BattleRoll): void {
    for (const d of [...this.dice, ...this.details]) d.destroy();
    this.dice = [];
    this.details = [];
    this.drawDice(r.attacker, -225, false);
    this.drawDice(r.defender, 225, false);
    this.totals.setText(`${r.attacker.total} : ${r.defender.total}`);
  }

  private drawDice(side: SideRoll, cx: number, rolling: boolean): void {
    const size = 24;
    const gap = 4;
    const perRow = 5;
    const y0 = 96;
    side.dice.forEach((v, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, side.dice.length - row * perRow);
      const x = cx + ((i % perRow) - (inRow - 1) / 2) * (size + gap);
      const removed = !rolling && side.removed.includes(i);
      const box = this.scene.add.rectangle(0, 0, size, size, 0xf6f1e7).setStrokeStyle(2, 0x1a1416);
      const label = text(this.scene, 0, 0, String(v), 15, '#1a1416', { fontStyle: 'bold' }).setOrigin(0.5);
      const d = this.scene.add.container(x, y0 + row * (size + gap), [box, label]).setAlpha(removed ? 0.3 : 1);
      this.body.add(d);
      this.dice.push(d);
    });
    if (rolling) return;
    const parts = [`주사위 ${side.dice.filter((_, i) => !side.removed.includes(i)).reduce((a, b) => a + b, 0)}`];
    if (side.intellect) parts.push(`지력 ${side.intellect}`);
    if (side.attribute) parts.push(`속성 ${side.attribute > 0 ? '+' : ''}${side.attribute}`);
    if (side.flat) parts.push(`+${side.flat}`);
    if (side.fixed !== null) parts.splice(0, parts.length, `고정 ${side.fixed}`);
    const rows = Math.ceil(side.dice.length / perRow);
    const detail = text(this.scene, cx, y0 + rows * (size + gap) - 6, parts.join(' · '), 11, COLOR.muted).setOrigin(0.5, 0);
    this.body.add(detail);
    this.details.push(detail);
  }

  say(value: string): void {
    this.message.setText(value);
  }

  finish(value: string): void {
    this.result.setText(value);
  }

  close(): void {
    this.open = false;
    this.scene.tweens.add({ targets: this.root, alpha: 0, duration: 160, onComplete: () => this.root.setVisible(false) });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((r) => this.scene.time.delayedCall(ms, r));
  }
}
