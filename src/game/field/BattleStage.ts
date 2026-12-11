import { GameObjects, Scene } from 'phaser';
import { judgeBattle, type BattleRoll, type SideRoll } from '../../rules';
import { assetId } from '../assets';
import { faceTexture } from '../portrait';
import { sfx } from '../sfx';
import { drum, ribbon, waxSeal } from '../chrome';
import { COLOR, fitText, text } from '../theme';
import type { BoardView } from './BoardView';
import { DieView } from './Dice';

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
  /** 사람이 조작하는 쪽 (공격 쪽이 사람이면 VS 아래 굴리기 단추를 눌러야 굴림) */
  human: boolean;
}

const SIDE_X = 200;
const PLATFORM_Y = -36;
const PLATFORM_R = 88;
const PILLAR = 64;
const DIE = 42;
/** 한 줄에 주사위 3개 (팬 리메이크 영상과 같은 배치) */
const PER_ROW = 3;
const DICE_Y = 152;
const SCORE_Y = -198;
const SCORE_X = 118;
/** VS 바로 아래 둥근 굴리기 단추 (원작 전투 화면과 같은 자리) */
const ROLL_Y = 34;

/** 점수는 두 자리 (00부터) */
const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0');

/**
 * 맵 위 전투 무대 (원작처럼 판 위에서 싸움, 연출 순서는 원작 구동 화면 기준 — docs/reference-analysis.md 2-2절):
 * 싸우는 칸 근처로 카메라가 가고, 양쪽 발판이 솟아올라 팀원들이 서고, 가운데 VS, 위에 양쪽 점수(00부터).
 * 굴림: 모든 주사위가 1로 놓임 → VS 아래 굴리기 단추를 누름(공격 쪽이 사람일 때, 아니면 저절로) → 공격 쪽 캐릭터가 달려들어 벰 → 공격 쪽 주사위가 함께 구르다 왼쪽부터 하나씩 멈춤
 * → 다 멈추면 점수가 보정까지 더한 최종값으로 한 번에 바뀜 → 방어 쪽도 같게 → 점수 아래 승리·패배, 진 쪽 캐릭터는 흰 빛으로 사라짐.
 */
export class BattleStage {
  private root: GameObjects.Container;
  private scores!: [GameObjects.Text, GameObjects.Text];
  private stamps: GameObjects.GameObject[] = [];
  /** 공격·방어 쪽 깃발 색 (승패 밀랍 인장 색) */
  private sideColors: [number, number] = [COLOR.button, COLOR.button];
  private message!: GameObjects.Text;
  private result!: GameObjects.Text;
  private dice: DieView[] = [];
  private details: GameObjects.Text[] = [];
  /** 양쪽 발판 위 캐릭터 묶음 (공격 동작·사라짐에 씀. 발판은 제자리) */
  private crews: [GameObjects.Container, GameObjects.Container] | null = null;
  private lastRoll: BattleRoll | null = null;
  /** 공격 쪽이 사람이면 단추를 눌러야 굴림, 아니면 잠깐 뒤 저절로 눌림 */
  private manual = false;
  private rollBtn: { box: GameObjects.Container; disc: GameObjects.Arc } | null = null;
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
    this.stamps = [];
    this.sideColors = [attacker.color, defender.color];
    this.lastRoll = null;
    this.manual = attacker.human;
    const c = this.board.stageCenter(at.x, at.y);
    this.board.focusWorld(c.x, c.y);
    this.board.setMinimapVisible(false);
    // 판은 가까이 보기 배율로 커져 있으니 무대는 그만큼 줄여 화면 크기 그대로
    this.root.setPosition(c.x, c.y).setScale(1 / this.board.zoomLevel).setVisible(true).setAlpha(1);

    const dim = this.scene.add.rectangle(0, 0, this.board.area.w * 2, this.board.area.h * 2, 0x0d0805, 0.58).setInteractive();
    this.root.add(dim);
    // 위 제목줄: 붉은 군기 띠 위 연대기 문장
    this.root.add(ribbon(this.scene, Math.min(this.board.area.w - 20, 640), 46, 0x8c2f24).setPosition(0, -262));
    this.root.add(fitText(text(this.scene, 0, -262, title, 19, '#fff3d6', { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 4 }).setOrigin(0.5), Math.min(this.board.area.w - 20, 640) - 90));
    const head = text(this.scene, 0, SCORE_Y - 30, '전 투', 26, '#ffe1a8', { fontStyle: 'bold', stroke: '#5a1206', strokeThickness: 7 }).setOrigin(0.5).setScale(0.3);
    this.root.add(head);
    this.scene.tweens.add({ targets: head, scale: 1, duration: 300, ease: 'Back.easeOut' });
    // 양쪽 점수: 둥근 받침 위 두 자리 숫자
    this.scores = [-1, 1].map((sgn) => {
      const x = sgn * SCORE_X;
      this.root.add(this.scene.add.circle(x, SCORE_Y, 42, 0x24170e, 0.86).setStrokeStyle(4, sgn < 0 ? attacker.color : defender.color));
      this.root.add(this.scene.add.circle(x, SCORE_Y, 47).setStrokeStyle(2, COLOR.brass));
      const t = text(this.scene, x, SCORE_Y, '00', 52, '#ffffff', { fontStyle: 'bold', stroke: '#2a1a06', strokeThickness: 8 }).setOrigin(0.5);
      this.root.add(t);
      return t;
    }) as [GameObjects.Text, GameObjects.Text];
    this.root.add(text(this.scene, 0, SCORE_Y + 8, ':', 42, COLOR.gold, { fontStyle: 'bold', stroke: '#2a1a06', strokeThickness: 6 }).setOrigin(0.5));

    this.crews = [this.platform(attacker, -SIDE_X, '공격', 0), this.platform(defender, SIDE_X, '방어', 120)];

    const vs = text(this.scene, 0, PLATFORM_Y - 10, 'VS', 54, '#ff5a5f', { fontStyle: 'bold italic', stroke: '#2a0a06', strokeThickness: 7 }).setOrigin(0.5).setScale(0.2);
    this.root.add(vs);
    this.scene.tweens.add({ targets: vs, scale: 1, duration: 260, delay: 260, ease: 'Back.easeOut' });

    this.rollBtn = this.makeRollButton();
    this.message = text(this.scene, 0, ROLL_Y + 50, '', 16, COLOR.ink, { align: 'center', backgroundColor: '#1c120acc', padding: { x: 8, y: 4 }, wordWrap: { width: 220, useAdvancedWrap: true } }).setOrigin(0.5, 0).setVisible(false);
    // 결과 글은 양쪽 주사위 사이 가운데 (아래 줄 설명과 겹치지 않게)
    this.result = text(this.scene, 0, DICE_Y + 40, '', 19, '#ffffff', { fontStyle: 'bold', align: 'center', backgroundColor: '#1c120acc', padding: { x: 10, y: 6 }, wordWrap: { width: 230, useAdvancedWrap: true } }).setOrigin(0.5);
    this.result.setVisible(false);
    this.root.add([this.message, this.result]);
    this.open = true;
  }

  /** 솟아오르는 발판 + 그 위에 선 팀원(또는 수문장) + 이름띠. 캐릭터 묶음을 돌려줌 */
  private platform(f: Fighter, x: number, role: string, delay: number): GameObjects.Container {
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
    const crew = this.scene.add.container(0, 0, this.fighters(f));
    box.add(crew);
    const label = fitText(text(this.scene, 0, PLATFORM_Y + ry + PILLAR + 20, `${role} · ${f.name}`, 17, '#ffffff', { fontStyle: 'bold', backgroundColor: '#' + f.color.toString(16).padStart(6, '0'), padding: { x: 10, y: 4 } }).setOrigin(0.5), 260);
    box.add(label);
    this.root.add(box);
    box.setAlpha(0).setY(70);
    this.scene.tweens.add({ targets: box, y: 0, alpha: 1, duration: 320, delay, ease: 'Back.easeOut' });
    return crew;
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
    const out: GameObjects.GameObject[] = [this.scene.add.circle(x, y - h * 0.45, r + 3, 0x1a1009)];
    if (face) out.push(this.scene.add.image(x, y - h * 0.45, face).setDisplaySize(r * 2, r * 2).setAlpha(alpha));
    return out;
  }

  /**
   * 굴림 연출 (원작 구동 화면 기준): 모든 주사위가 1로 놓임 → 공격 쪽 캐릭터가 달려들어 벰
   * → 공격 쪽 주사위가 함께 구르다 왼쪽부터 하나씩 멈춤 → 다 멈추면 점수가 최종값(지력·속성 보정 포함)으로 한 번에 → 방어 쪽도 같게.
   * speed는 진행 속도 배율
   */
  async roll(r: BattleRoll, speed: number): Promise<void> {
    this.clearDice();
    this.lastRoll = r;
    this.setScore(0, 0, false);
    this.setScore(1, 0, false);
    const sides = [r.attacker, r.defender] as const;
    const views = sides.map((side, i) => this.layDice(side, i === 0 ? -SIDE_X : SIDE_X));
    await this.wait(300 / speed);
    await this.pressRoll(speed);
    await this.attack(speed);
    await this.wait(200 / speed);
    for (let i = 0; i < 2; i++) {
      await Promise.all(views[i].map((d, k) => d.tumble(sides[i].dice[k], (650 + k * 330) / speed, DIE * 0.6, k === 0)));
      await this.wait(260 / speed);
      this.setScore(i, sides[i].total, true);
      await this.wait(520 / speed);
    }
    this.drawDetails(r);
  }

  /** 카드로 바뀐 결과를 바로 보여 줌 (주사위 다시 그림, 점수는 최종값) */
  update(r: BattleRoll): void {
    this.clearDice();
    this.lastRoll = r;
    [r.attacker, r.defender].forEach((side, i) => {
      this.layDice(side, i === 0 ? -SIDE_X : SIDE_X).forEach((d, k) => d.face(side.dice[k], side.removed.includes(k)));
      this.setScore(i, side.total, true);
    });
    this.drawDetails(r);
  }

  private setScore(i: number, v: number, pop: boolean): void {
    const t = this.scores[i];
    t.setText(pad2(v));
    if (!pop) return;
    this.scene.tweens.add({ targets: t, scale: { from: 1.35, to: 1 }, duration: 200, ease: 'Back.easeOut' });
  }

  /** VS 아래 둥근 굴리기 단추 (처음엔 숨김) */
  private makeRollButton(): { box: GameObjects.Container; disc: GameObjects.Arc } {
    // 전쟁 북 위에 흰 주사위 (테마 A안)
    const ring = this.scene.add.circle(0, 0, 46, 0xffd166, 0.3);
    const { parts, hit: disc } = drum(this.scene, 36);
    const die = new DieView(this.scene, 0, -11, 24, 6);
    const label = text(this.scene, 0, 38, '굴리기', 16, COLOR.ink, { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 4 }).setOrigin(0.5);
    const box = this.scene.add.container(0, ROLL_Y, [ring, ...parts, die, label]).setVisible(false);
    this.scene.tweens.add({ targets: ring, scale: 1.2, alpha: 0, duration: 900, repeat: -1 });
    this.root.add(box);
    return { box, disc };
  }

  /**
   * 굴리기 단추: 공격 쪽이 사람이면 누를 때까지 기다리고, 아니면 잠깐 뒤 저절로 눌림 (원작은 이 단추를 눌러 굴림).
   * 동점으로 다시 굴릴 때도 다시 누름
   */
  private pressRoll(speed: number): Promise<void> {
    const btn = this.rollBtn;
    if (!btn) return Promise.resolve();
    btn.box.setVisible(true).setScale(0.4).setAlpha(1);
    this.scene.tweens.add({ targets: btn.box, scale: 1, duration: 200 / speed, ease: 'Back.easeOut' });
    return new Promise((resolve) => {
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        btn.disc.removeInteractive();
        this.say('');
        sfx.clack(this.scene, 0.7);
        this.scene.tweens.add({ targets: btn.box, scale: 0.85, duration: 80, yoyo: true, onComplete: () => (btn.box.setVisible(false), resolve()) });
      };
      if (this.manual) {
        this.say('굴리기 단추를 누르세요');
        btn.disc.setInteractive({ useHandCursor: true }).once('pointerup', go);
      } else this.scene.time.delayedCall(550 / speed, go);
    });
  }

  /** 공격 쪽 캐릭터(발판은 제자리)가 방어 쪽으로 달려들어 베고 돌아옴. 벨 때 빛 줄기 + 방어 쪽 흔들림 */
  private async attack(speed: number): Promise<void> {
    if (!this.crews) return;
    const [att, def] = this.crews;
    sfx.whoosh(this.scene);
    await new Promise<void>((resolve) =>
      this.scene.tweens.add({
        targets: att,
        x: SIDE_X * 1.15,
        y: -12,
        duration: 200 / speed,
        ease: 'Quad.easeIn',
        yoyo: true,
        hold: 160 / speed,
        onYoyo: () => this.slash(def, speed),
        onComplete: () => (att.setPosition(0, 0), resolve()),
      }),
    );
  }

  /** 방어 쪽 캐릭터 위로 같은 방향 빛 줄기 두 줄(베기) + 흔들림 */
  private slash(def: GameObjects.Container, speed: number): void {
    sfx.clack(this.scene, 1);
    const cx = SIDE_X;
    const g = this.scene.add.graphics();
    for (const [x0, y0, x1, y1] of [
      [cx - 72, PLATFORM_Y - 126, cx + 60, PLATFORM_Y + 16],
      [cx - 46, PLATFORM_Y - 138, cx + 84, PLATFORM_Y + 2],
    ]) {
      g.lineStyle(16, 0x8fd3ff, 0.4).lineBetween(x0, y0, x1, y1);
      g.lineStyle(5, 0xffffff, 1).lineBetween(x0, y0, x1, y1);
    }
    this.root.add(g);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 320 / speed, delay: 60 / speed, onComplete: () => g.destroy() });
    this.scene.tweens.add({ targets: def, x: 9, duration: 45 / speed, yoyo: true, repeat: 2, onComplete: () => def.setX(0) });
  }

  /** 진 쪽 캐릭터가 하얗게 빛나며 위로 흩어져 사라짐 */
  private vanish(i: number): void {
    const crew = this.crews?.[i];
    if (!crew) return;
    crew.each((o: GameObjects.GameObject) => (o as GameObjects.Image).setTintFill?.(0xffffff));
    const x = (i === 0 ? -1 : 1) * SIDE_X;
    const glow = this.scene.add.ellipse(x, PLATFORM_Y - 64, 170, 210, 0xffffff, 0.85).setScale(0.5).setAlpha(0);
    this.root.add(glow);
    this.scene.tweens.add({ targets: glow, alpha: { from: 0.9, to: 0 }, scale: 1.35, duration: 700, ease: 'Quad.easeOut', onComplete: () => glow.destroy() });
    this.scene.tweens.add({ targets: crew, alpha: 0, y: -30, duration: 560, delay: 160 });
  }

  private clearDice(): void {
    for (const d of [...this.dice, ...this.details]) d.destroy();
    this.dice = [];
    this.details = [];
  }

  /** 발판 아래에 주사위를 1로 놓음 (한 줄 3개) */
  private layDice(side: SideRoll, cx: number): DieView[] {
    const gap = 10;
    const out = side.dice.map((_, i) => {
      const row = Math.floor(i / PER_ROW);
      const inRow = Math.min(PER_ROW, side.dice.length - row * PER_ROW);
      const x = cx + ((i % PER_ROW) - (inRow - 1) / 2) * (DIE + gap);
      const d = new DieView(this.scene, x, DICE_Y + row * (DIE + gap + 4), DIE, 6);
      this.root.add(d);
      return d;
    });
    this.dice.push(...out);
    return out;
  }

  /** 주사위 아래 한 줄: 주사위 합 · 지력 · 속성 */
  private drawDetails(r: BattleRoll): void {
    [r.attacker, r.defender].forEach((side, i) => {
      const parts = [`주사위 ${side.dice.filter((_, k) => !side.removed.includes(k)).reduce((a, b) => a + b, 0)}`];
      if (side.intellect) parts.push(`지력 ${side.intellect}`);
      if (side.attribute) parts.push(`속성 ${side.attribute > 0 ? '+' : ''}${side.attribute}`);
      if (side.flat) parts.push(`+${side.flat}`);
      if (side.fixed !== null) parts.splice(0, parts.length, `고정 ${side.fixed}`);
      const rows = Math.ceil(side.dice.length / PER_ROW);
      const detail = text(this.scene, i === 0 ? -SIDE_X : SIDE_X, DICE_Y + rows * (DIE + 14) - 16, parts.join(' · '), 16, '#e8eef5', { backgroundColor: '#1c120aaa', padding: { x: 6, y: 2 } }).setOrigin(0.5, 0);
      this.root.add(detail);
      this.details.push(detail);
    });
  }

  say(value: string): void {
    this.message.setText(value).setVisible(value !== '');
  }

  /** 결과 글 + 점수 아래 승리·패배 도장 (무효·결사 돌격은 양쪽 같은 도장) */
  finish(value: string): void {
    this.result.setText(value).setVisible(true);
    if (!this.lastRoll || this.stamps.length) return;
    const out = judgeBattle(this.lastRoll);
    const words: [string, string] | null =
      out.kind === 'win' ? (out.winner === 'attacker' ? ['승리', '패배'] : ['패배', '승리']) : out.kind === 'void' ? ['무효', '무효'] : out.kind === 'mutual-ruin' ? ['결사 돌격', '결사 돌격'] : null;
    if (!words) return;
    sfx.stamp(this.scene);
    // 진 쪽(결사 돌격은 양쪽) 캐릭터가 흰 빛으로 사라짐
    words.forEach((w, i) => (w === '패배' || w === '결사 돌격') && this.scene.time.delayedCall(260, () => this.vanish(i)));
    words.forEach((w, i) => {
      // 밀랍 인장: 이긴 쪽은 그 깃발 색, 진 쪽은 잿빛
      const win = w === '승리';
      const color = win ? this.sideColors[i] : 0x5d5550;
      const t = waxSeal(this.scene, (i === 0 ? -1 : 1) * SCORE_X, SCORE_Y + 66, win ? 84 : 72, color, w, w.length > 2 ? 17 : win ? 26 : 22)
        .setScale(2.2)
        .setAlpha(0)
        .setAngle(i === 0 ? -8 : 8);
      this.root.add(t);
      this.stamps.push(t);
      this.scene.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 220, delay: i * 90, ease: 'Back.easeOut' });
    });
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
