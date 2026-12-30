import { GameObjects, Scene } from 'phaser';
import { judgeBattle, type BattleRoll, type DiceSkin, type SideRoll } from '../../rules';
import { battleArtOf, fetchBattleArt, hitArt } from '../battleArt';
import { assetId } from '../assets';
import { calm } from '../calm';
import { faceTexture } from '../portrait';
import { sfx } from '../sfx';
import { haptics } from '../device';
import { drum, drumPress, ribbon, waxSeal } from '../chrome';
import { TICKER_H } from '../layout';
import { COLOR, fitText, onTop, pillLabel, text, onPress } from '../theme';
import { SHADE, type BoardView } from './BoardView';
import { DieView } from './Dice';
import { BattleFx, FX, signature, type Word } from './BattleFx';
import { playCutIn, type CutInFace } from './CutIn';
import { chessman } from '../../rules';
import { personalName } from '../theme';

export interface Fighter {
  name: string;
  /** 플레이어 색 (수문장이면 진홍) */
  color: number;
  /** 유닛이면 팀원 전원 (roller = 이번 전투에서 주사위를 굴리는 체스맨) */
  members: { chessman: string; roller: boolean; slot: 'attack' | 'defense' | 'intellect' }[];
  /** 팀에 영웅 등급이 있음 (컷인을 길게) */
  hero: boolean;
  /** 수문장 그림 키 (유닛이면 null) */
  keeper: string | null;
  /** 그림이 없을 때 쓸 이름과 속성 색 */
  short: string;
  attrColor: number;
  /** 사람이 조작하는 쪽 (공격 쪽이 사람이면 VS 아래 굴리기 단추를 눌러야 굴림) */
  human: boolean;
  /** 「내 그림자」: 어둡게 그림 */
  shade?: boolean;
  /** 휘두르는 동작 (주사위를 굴리는 체스맨의 속성에서 정함) */
  style: AttackStyle;
  /** 내가 고른 주사위 빛깔 (없으면 상아) */
  dice?: DiceSkin;
}

/**
 * 공격 동작 (원작 전투 화면의 「베는 동작 + 빛 줄기」에서 얻은 생각을 속성마다 다르게 넓힘 [제안]):
 * 검 = 두 번 베기(초승달 빛), 성배 = 빛 구슬 쏘기, 지팡이 = 뛰어올라 내려찍기(충격파), 원반 = 세 번 빠르게 베기,
 * 기본형 = 짧게 찌르기, 수문장·마물 = 할퀴기(세 줄 손톱 자국), 총·활을 든 캐릭터 = 제자리에서 쏘기.
 * 맞는 순간에는 때린 캐릭터의 전용 타격 효과(fx-hit-<id>)와 효과음이 터짐
 */
export type AttackStyle = 'sword' | 'magic' | 'smash' | 'rush' | 'jab' | 'claw' | 'shot';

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
/** 전투 빨리 보기 배율 */
export const BATTLE_BOOST = 3;
const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0');

/**
 * 맵 위 전투 무대 (원작처럼 판 위에서 싸움, 연출 순서는 원작 구동 화면 기준 — docs/reference-analysis.md 2-2절):
 * 싸우는 칸 근처로 카메라가 가고, 양쪽 발판이 솟아올라 팀원들이 서고, 가운데 VS, 위에 양쪽 점수(00부터).
 * 굴림: 모든 주사위가 1로 놓임 → VS 아래 굴리기 단추를 누름(공격 쪽이 사람일 때, 아니면 저절로) → 공격 쪽 캐릭터가 달려들어 벰 → 공격 쪽 주사위가 함께 구르다 왼쪽부터 하나씩 멈춤
 * → 다 멈추면 점수가 보정까지 더한 최종값으로 한 번에 바뀜 → 방어 쪽도 같게 → 점수 아래 승리·패배, 진 쪽 캐릭터는 흰 빛으로 사라짐.
 */
export class BattleStage {
  private root: GameObjects.Container;
  private fx: BattleFx;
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
  /** 양쪽에서 앞에 크게 선 캐릭터 (휘두를 때 이 그림을 기울임) */
  private heroes: [GameObjects.Components.Transform | null, GameObjects.Components.Transform | null] = [null, null];
  private styles: [AttackStyle, AttackStyle] = ['sword', 'sword'];
  private fightersNow: [Fighter, Fighter] | null = null;
  private pendingSupport: GameObjects.Image | null = null;
  /** 지력 자리 팀원 그림 (3인 팀에서 점수에 지력을 보탤 때 빛을 쏨) */
  private supports: [GameObjects.Image | null, GameObjects.Image | null] = [null, null];
  /** 컷인은 전투마다 쪽별로 한 번 (동점으로 다시 굴릴 때는 생략) */
  private cutDone: [boolean, boolean] = [false, false];
  private lastRoll: BattleRoll | null = null;
  /** 공격 쪽이 사람이면 단추를 눌러야 굴림, 아니면 잠깐 뒤 저절로 눌림 */
  private manual = false;
  /** 자동 진행 중이면 사람 쪽 굴리기 단추도 저절로 눌림 */
  private autoPress = false;
  /** 사람이 굴리기 단추를 누르길 기다리는 중이면 그 누름 */
  private waitingPress: (() => void) | null = null;
  private rollBtn: { box: GameObjects.Container; disc: GameObjects.Arc } | null = null;
  /** 전투 빨리 보기 [제안 2026-12-19]: 전투 창을 누르면 이 전투만 연출이 빨라짐 (닫으면 보통으로) */
  private boosted = false;
  private boostTag: GameObjects.Text | null = null;
  /** 빨리 보기를 켜고 끌 때 판 화면이 시간 배율을 바꿈 */
  onBoost: ((on: boolean) => void) | null = null;
  /** 전투 늘 빠르게 [제안 2026-12-19]: 켜져 있으면 전투 창이 처음부터 빨리 보기로 열림 (설정·판 메뉴) */
  alwaysFast = false;
  /** 흔들어 굴리기를 켜 두었으면 안내 글에 함께 적음 */
  shakeHint = false;
  open = false;

  constructor(
    private scene: Scene,
    private board: BoardView,
  ) {
    this.root = scene.add.container(0, 0).setVisible(false);
    board.stageLayer.add(this.root);
    this.fx = new BattleFx(scene, this.root);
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
    // 전투 빨리 보기: 굴리기 단추가 아닌 곳을 누르면 켜고, 다시 누르면 끔
    this.boosted = false;
    onPress(dim, () => this.setBoost(!this.boosted));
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

    this.styles = [attacker.style, defender.style];
    this.fightersNow = [attacker, defender];
    // 아직 못 받은 그림이 있으면 이 싸움 것부터, 그중에서도 달려 나가는(주사위를 굴리는) 체스맨 먼저
    const crew = [attacker, defender].flatMap((f) => f.members).sort((a, b) => Number(b.roller) - Number(a.roller));
    const keepers = [attacker, defender].flatMap((f) => (f.keeper ? [hitArt(f.keeper)] : []));
    void fetchBattleArt(this.scene, [...keepers, ...battleArtOf(crew.map((m) => m.chessman))]);
    this.cutDone = [false, false];
    this.supports = [null, null];
    this.crews = [this.platform(attacker, -SIDE_X, '공격', 0, true), this.platform(defender, SIDE_X, '방어', 120, false)];
    // 주사위를 굴리는 팀원(또는 수문장)이 맨 마지막에 들어 있음
    this.heroes = this.crews.map((c) => (c.last as unknown as GameObjects.Components.Transform | null) ?? null) as [GameObjects.Components.Transform | null, GameObjects.Components.Transform | null];

    const vs = text(this.scene, 0, PLATFORM_Y - 10, 'VS', 54, '#ff5a5f', { fontStyle: 'bold italic', stroke: '#2a0a06', strokeThickness: 7 }).setOrigin(0.5).setScale(0.2);
    this.root.add(vs);
    this.scene.tweens.add({ targets: vs, scale: 1, duration: 260, delay: 260, ease: 'Back.easeOut' });

    this.rollBtn = this.makeRollButton();
    this.message = text(this.scene, 0, ROLL_Y + 50, '', 16, COLOR.ink, { align: 'center', backgroundColor: '#1c120acc', padding: { x: 8, y: 4 }, wordWrap: { width: 220, useAdvancedWrap: true } }).setOrigin(0.5, 0).setVisible(false);
    // 결과 글은 양쪽 주사위 사이 가운데 (아래 줄 설명과 겹치지 않게)
    this.result = text(this.scene, 0, DICE_Y + 40, '', 19, '#ffffff', { fontStyle: 'bold', align: 'center', backgroundColor: '#1c120acc', padding: { x: 10, y: 6 }, wordWrap: { width: 230, useAdvancedWrap: true } }).setOrigin(0.5);
    this.result.setVisible(false);
    this.root.add([this.message, this.result]);
    // 아래 가운데 작은 안내: 「화면을 누르면 빠르게 ▶▶」 ↔ 「▶▶ 3배 빠르게 · 누르면 보통」
    this.boostTag = text(this.scene, 0, Math.min((this.board.area.h - TICKER_H) / 2 - 22, 330), '', 17, '#ffe7b8', { fontStyle: 'bold', backgroundColor: '#1c120acc', padding: { x: 10, y: 5 } }).setOrigin(0.5, 1);
    this.root.add(this.boostTag);
    this.showBoostTag();
    this.open = true;
    if (this.alwaysFast) this.setBoost(true, false);
  }

  /**
   * 인연 이야기 [제안 2026-12-29]: 사연 있는 두 사람이 맞붙으면 굴리기 전에 한마디씩.
   * 주사위가 놓일 자리(이름표 아래)에 말풍선으로 띄우고, 읽을 만큼 기다렸다 사라짐
   */
  async talk(lines: readonly { side: 0 | 1; say: string }[], speed: number): Promise<void> {
    const bubbles: GameObjects.Container[] = [];
    for (const { side, say } of lines) {
      const w = Math.min(276, this.board.area.w / 2 - 20);
      const t = text(this.scene, 0, 0, say, 19, '#2a1a0c', { fontStyle: 'bold', align: 'center', lineSpacing: 4, wordWrap: { width: w - 28, useAdvancedWrap: true } }).setOrigin(0.5);
      const h = t.height + 24;
      const g = this.scene.add.graphics();
      g.fillStyle(0xfff3d6, 0.97).fillRoundedRect(-w / 2, -h / 2, w, h, 14).fillTriangle(-12, -h / 2 + 1, 12, -h / 2 + 1, 0, -h / 2 - 14);
      g.lineStyle(3, this.sideColors[side], 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
      const x = (side ? 1 : -1) * Math.min(SIDE_X, this.board.area.w / 2 - w / 2 - 8);
      const b = this.scene.add.container(x, DICE_Y + h / 2 - 8, [g, t]).setAlpha(0).setScale(0.8);
      this.root.add(b);
      bubbles.push(b);
      this.scene.tweens.add({ targets: b, alpha: 1, scale: 1, duration: 200 / speed, ease: 'Back.easeOut' });
      await this.wait(1100 / speed);
    }
    await this.wait(900 / speed);
    this.scene.tweens.add({ targets: bubbles, alpha: 0, duration: 180 / speed, onComplete: () => bubbles.forEach((b) => b.destroy()) });
    await this.wait(200 / speed);
  }

  /** 전투 빨리 보기 켜기·끄기 [제안 2026-12-19]. sound = 눌러서 켤 때 휙 소리 */
  setBoost(on: boolean, sound = true): void {
    if (this.boosted === on) return;
    this.boosted = on;
    this.onBoost?.(on);
    this.showBoostTag();
    if (on && sound) sfx.whoosh(this.scene);
  }

  private showBoostTag(): void {
    this.boostTag?.setText(this.boosted ? `▶▶ ${BATTLE_BOOST}배 빠르게 · 누르면 보통` : '화면을 누르면 빠르게 ▶▶').setColor(this.boosted ? '#ffd257' : '#ffe7b8');
  }

  /** 솟아오르는 발판 + 그 위에 선 팀원(또는 수문장) + 이름띠. 캐릭터 묶음을 돌려줌 */
  private platform(f: Fighter, x: number, role: string, delay: number, faceRight: boolean): GameObjects.Container {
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
    this.pendingSupport = null;
    const crew = this.scene.add.container(0, 0, this.fighters(f));
    this.supports[faceRight ? 0 : 1] = this.pendingSupport;
    // 말 그림은 모두 왼쪽을 보고 그려져 있어, 왼쪽(공격) 발판의 캐릭터는 뒤집어 서로 마주 보게
    if (faceRight) crew.each((o: GameObjects.GameObject) => o instanceof GameObjects.Image && o.setFlipX(true));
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
    // 그림자는 어둡게. 맞을 때 번쩍인 뒤에도 돌아오게 그림에 적어 둠
    const dim = (list: GameObjects.GameObject[]) => {
      if (f.shade) for (const o of list) if (o instanceof GameObjects.Image) o.setTint(SHADE).setData('shade', true);
      return list;
    };
    others.forEach((m, i) => {
      const fig = dim(this.figure(m.chessman, spots[i].x, PLATFORM_Y + spots[i].y, 112, 0.75));
      if (m.slot === 'intellect' && fig[0] instanceof GameObjects.Image) this.pendingSupport = fig[0];
      out.push(...fig);
    });
    out.push(...dim(this.figure(roller.chessman, 0, PLATFORM_Y + 12, 150, 1)));
    return out;
  }

  private figure(id: string, x: number, y: number, h: number, alpha: number): GameObjects.GameObject[] {
    const key = assetId.piece(id);
    if (this.scene.textures.exists(key)) {
      const img = this.scene.add.image(x, y, key).setOrigin(0.5, 0.92).setAlpha(alpha).setData('chessman', id);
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
    const views = sides.map((side, i) => this.layDice(side, i as 0 | 1));
    await this.wait(300 / speed);
    await this.pressRoll(speed);
    // 공격 쪽: 컷인 → 대표 캐릭터가 휘두름 → 주사위 → (지력 자리가 점수를 보탬)
    await this.cutIn(0, false, speed);
    await this.attack(0, speed);
    await this.wait(200 / speed);
    for (let i = 0; i < 2; i++) {
      // 방어 쪽: 컷인 → 막는 자세로 주사위
      if (i === 1) {
        await this.cutIn(1, false, speed);
        this.guard(speed);
      }
      await Promise.all(views[i].map((d, k) => d.tumble(sides[i].dice[k], (650 + k * 330) / speed, DIE * 0.6, k === 0)));
      await this.wait(260 / speed);
      await this.scoreUp(i as 0 | 1, sides[i], speed);
      await this.wait(520 / speed);
    }
    this.drawDetails(r);
  }

  /** 카드로 바뀐 결과를 바로 보여 줌 (주사위 다시 그림, 점수는 최종값) */
  update(r: BattleRoll): void {
    this.clearDice();
    this.lastRoll = r;
    [r.attacker, r.defender].forEach((side, i) => {
      this.layDice(side, i as 0 | 1).forEach((d, k) => d.face(side.dice[k], side.removed.includes(k)));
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
    const die = new DieView(this.scene, 0, -11, 24, 6, this.fightersNow?.[0].dice);
    const label = pillLabel(this.scene, 0, 40, '굴리기', 16);
    const box = this.scene.add.container(0, ROLL_Y, [ring, ...parts, die, ...label]).setVisible(false);
    if (!calm()) this.scene.tweens.add({ targets: ring, scale: 1.2, alpha: 0, duration: 900, repeat: -1 });
    this.root.add(box);
    return { box, disc };
  }

  /** 자동 진행 켜기·끄기. 굴리기 단추를 기다리는 중에 켜면 바로 누름 */
  setAutoPress(on: boolean): void {
    this.autoPress = on;
    if (on) this.waitingPress?.();
  }

  /** 흔들어 굴리기 [제안 2026-12-29]: 지금 사람이 굴릴 차례이고 단추가 눌리는 자리면 그 단추와 누름 */
  shakeTarget(): { box: GameObjects.Container; press: () => void } | null {
    const go = this.waitingPress;
    return go && this.rollBtn && onTop(this.scene, this.rollBtn.disc) ? { box: this.rollBtn.box, press: go } : null;
  }

  /**
   * 굴리기 단추: 공격 쪽이 사람이면 누를 때까지 기다리고 (자동 진행 중이면 저절로), 아니면 잠깐 뒤 저절로 눌림 (원작은 이 단추를 눌러 굴림).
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
        this.waitingPress = null;
        btn.disc.removeInteractive();
        this.say('');
        sfx.clack(this.scene, 0.7);
        this.scene.tweens.add({ targets: btn.box, scale: 0.85, duration: 80, yoyo: true, onComplete: () => (btn.box.setVisible(false), resolve()) });
      };
      if (this.manual && !this.autoPress) {
        this.say(this.shakeHint ? '굴리기 단추를 누르거나 흔드세요' : '굴리기 단추를 누르세요');
        this.waitingPress = go;
        btn.disc.setInteractive(drumPress(btn.disc)).once('pointerup', go);
      } else this.scene.time.delayedCall(550 / speed, go);
    });
  }

  /**
   * 컷인 (CutIn.ts). 영웅이 있는 팀은 늘 길게, 아니면 짧게. force = 큰 점수 차로 이긴 마지막 일격 앞
   */
  private async cutIn(i: 0 | 1, force: boolean, speed: number): Promise<void> {
    const f = this.fightersNow?.[i];
    if (!f) return;
    if (!force && this.cutDone[i]) return;
    this.cutDone[i] = true;
    const faces: CutInFace[] = f.keeper
      ? [{ texture: f.keeper, chessman: null, name: f.short }]
      : [...f.members]
          .sort((a, b) => Number(b.roller) - Number(a.roller))
          .map((m) => {
            const card = assetId.card(m.chessman);
            return { texture: this.scene.textures.exists(card) ? card : assetId.piece(m.chessman), chessman: m.chessman, name: personalName(chessman(m.chessman).name) };
          });
    const long = force || f.hero;
    await playCutIn(this.scene, this.root, { faces, color: f.color, side: i, long, width: Math.min(this.board.area.w, 720), y: PLATFORM_Y - 70, speed: long ? speed : speed * 1.1 });
  }

  /**
   * 점수: 주사위 합 → (3인 팀이면) 지력 자리 팀원이 빛을 쏘아 「+지력」을 보탬 → 남은 보정까지 더한 최종값.
   * 지력 자리가 없거나 고정값이면 원작처럼 최종값으로 한 번에
   */
  private async scoreUp(i: 0 | 1, side: SideRoll, speed: number): Promise<void> {
    const support = this.supports[i];
    const sum = side.dice.reduce((a, v, k) => a + (side.removed.includes(k) ? 0 : v), 0);
    if (!support || side.intellect <= 0 || side.fixed !== null) {
      this.setScore(i, side.total, true);
      return;
    }
    this.setScore(i, sum, true);
    await this.wait(260 / speed);
    // 지력 자리 팀원이 뛰며 빛 구슬을 점수로 보냄
    const crewX = (i === 0 ? -1 : 1) * SIDE_X;
    const sx = crewX + support.x;
    const sy = support.y - support.displayHeight * 0.7;
    this.scene.tweens.add({ targets: support, y: support.y - 16, duration: 120 / speed, yoyo: true });
    const orb = this.scene.add.circle(sx, sy, 12, 0xfff1c2).setStrokeStyle(4, 0x7fd0ff);
    const label = text(this.scene, sx, sy - 26, `+${side.intellect} 지력`, 22, '#bfe8ff', { fontStyle: 'bold', stroke: '#0b2238', strokeThickness: 6 }).setOrigin(0.5);
    this.root.add([orb, label]);
    sfx.whoosh(this.scene);
    this.scene.tweens.add({ targets: label, y: sy - 70, alpha: { from: 1, to: 0 }, duration: 900 / speed, ease: 'Quad.easeOut', onComplete: () => label.destroy() });
    await this.tw({ targets: orb, x: (i === 0 ? -1 : 1) * SCORE_X, y: SCORE_Y, duration: 360 / speed, ease: 'Sine.easeIn' });
    orb.destroy();
    this.ring((i === 0 ? -1 : 1) * SCORE_X, SCORE_Y, 0x7fd0ff, 0.8, speed);
    this.setScore(i, sum + side.intellect, true);
    if (side.total !== sum + side.intellect) {
      await this.wait(300 / speed);
      this.setScore(i, side.total, true);
    }
  }

  /** 방어 쪽: 대표 캐릭터가 막는 자세(뒤로 살짝 기울고 앞에 빛 방패) */
  private guard(speed: number): void {
    const hero = this.heroes[1];
    if (this.fx.sprite(FX.shield, SIDE_X - 70, PLATFORM_Y - 70, { width: 170, hold: 1500, alpha: 0.6 }, speed)) {
      if (hero) this.scene.tweens.add({ targets: hero, angle: 6, duration: 160 / speed, yoyo: true, hold: 1300 / speed });
      return;
    }
    const shield = this.scene.add.ellipse(SIDE_X - 70, PLATFORM_Y - 70, 46, 150, 0x9fd8ff, 0.35).setStrokeStyle(5, 0xe6f6ff, 0.9).setScale(0.3, 0.6).setAlpha(0);
    this.root.add(shield);
    this.scene.tweens.add({ targets: shield, scaleX: 1, scaleY: 1, alpha: 1, duration: 200 / speed, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: shield, alpha: 0, delay: 1500 / speed, duration: 300 / speed, onComplete: () => shield.destroy() });
    if (hero) this.scene.tweens.add({ targets: hero, angle: 6, duration: 160 / speed, yoyo: true, hold: 1300 / speed });
  }

  /**
   * 마지막 일격 (승패가 난 뒤 이긴 쪽): 대표 캐릭터가 결정타를 넣음. 팀원이 둘 이상이면 나머지도 함께 달려들어 뒤를 받침 (합동 일격)
   */
  private async finalBlow(a: 0 | 1, speed: number): Promise<void> {
    const crew = this.crews?.[a];
    if (!crew) return;
    const hero = this.heroes[a];
    const others = crew.list.filter((o): o is GameObjects.Image => o instanceof GameObjects.Image && (o as unknown) !== hero);
    if (others.length === 0) return this.attack(a, speed, 'finish');
    const d = a === 0 ? 1 : -1;
    const ms = (n: number) => n / speed;
    const base = others.map((f) => ({ x: f.x, y: f.y }));
    const color = this.sideColors[a];
    // 나머지 팀원은 대표보다 조금 늦게 달려가 바로 뒤에 섬 (잔상과 함께)
    const sc = others.map((f) => ({ sx: f.scaleX, sy: f.scaleY }));
    const spot = (k: number) => ({ x: base[k].x + d * (2 * SIDE_X - 150 - k * 46), y: PLATFORM_Y + 4 - k * 8 });
    const go = others.map((f, k) =>
      this.wait(ms(260 + k * 90)).then(async () => {
        if (this.canPose(f, 'run')) {
          // 동작 그림이 있으면 함께 달려가 한 방 자세로 뒤를 받침
          this.setPose(f, 'run');
          this.afterimages(f, crew, 230, color, speed);
          await this.tw({ targets: f, ...spot(k), duration: ms(230), ease: 'Quad.easeIn' });
          this.setPose(f, 'strike');
        } else await this.blink(f, crew, spot(k).x, spot(k).y, d, color, speed, { ...sc[k], lean: 10 });
      }),
    );
    await this.attack(a, speed, 'finish', true);
    await Promise.all(go);
    await Promise.all(others.map((f, k) => (this.canPose(f, 'run') ? this.runBack(f, base[k].x, base[k].y, speed) : this.blink(f, crew, base[k].x, base[k].y, -d, color, speed, { ...sc[k], lean: 0 }))));
  }

  /** 트윈 하나가 끝날 때까지 기다림 */
  private tw(cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((resolve) => this.scene.tweens.add({ ...cfg, onComplete: () => resolve() }));
  }

  /** 발밑에 이는 흙먼지 */
  private dust(x: number, y: number, d: number, speed: number): void {
    for (let k = 0; k < 3; k++) {
      const p = this.scene.add.ellipse(x - d * k * 14, y, 34 - k * 6, 16 - k * 3, 0xd9c7a3, 0.8);
      this.root.add(p);
      this.scene.tweens.add({ targets: p, x: p.x - d * 40, y: y - 10, scale: 1.8, alpha: 0, duration: 380 / speed, delay: (k * 40) / speed, ease: 'Quad.easeOut', onComplete: () => p.destroy() });
    }
  }

  /**
   * 공격 한 번 = 만화 한 동작: 준비(몸을 낮추고 젖힘) → 돌진(잔상) → 상대 발판 위에서 체중을 실은 한 방 → 그 자세로 잠깐 멈춤 → 뒤로 뛰어 제자리.
   * mode clash: 전투 처음의 맞부딪침 (상대가 막아 불꽃만 튐). finish: 승패가 난 뒤의 결정타 (전용 타격 효과·효과음·히트 스톱).
   * 발판은 제자리, 캐릭터만 움직임 (원작과 같음). 원거리(성배·총·활)는 제자리에서 쏨
   */
  private async attack(a: 0 | 1, speed: number, mode: 'clash' | 'finish' = 'clash', joint = false): Promise<void> {
    if (!this.crews) return;
    const crew = this.crews[a];
    const hero = this.heroes[a];
    const t = (1 - a) as 0 | 1;
    const d = a === 0 ? 1 : -1;
    const tx = (t === 0 ? -1 : 1) * SIDE_X;
    const hy = PLATFORM_Y - 70;
    const ms = (n: number) => n / speed;
    const finish = mode === 'finish';
    const style = this.styles[a];
    const mover = hero ?? crew;
    const [bx, by, sx0, sy0] = [mover.x, mover.y, mover.scaleX, mover.scaleY];
    if (crew.parentContainer) this.root.bringToTop(crew.parentContainer);
    const pose = (o: { x?: number; y?: number; angle?: number; sx?: number; sy?: number }, dur: number, ease = 'Quad.easeOut') => {
      const cfg: Record<string, unknown> = { targets: mover, duration: ms(dur), ease };
      if (o.x !== undefined) cfg.x = bx + d * o.x;
      if (o.y !== undefined) cfg.y = by + o.y;
      if (o.angle !== undefined && hero) cfg.angle = d * o.angle;
      if (o.sx !== undefined) cfg.scaleX = sx0 * o.sx;
      if (o.sy !== undefined) cfg.scaleY = sy0 * o.sy;
      return this.tw(cfg as Phaser.Types.Tweens.TweenBuilderConfig);
    };
    const contact = (power: number) => (finish ? this.smack(t, joint ? 2 : power, speed, { impact: true, sparks: style !== 'magic', wordSize: joint ? 250 : undefined }) : this.clash(t, speed));
    const fx = this.fx;
    const flip = d < 0;
    const k = finish ? 1 : 0.8;

    // 원거리: 성배(마법)는 빛 구슬, 총·활은 탄환. 제자리에서 쏨
    if (style === 'magic' || style === 'shot') {
      if (style === 'magic') {
        const sx = -tx + d * 34;
        const sy = PLATFORM_Y - 118;
        const glow = this.scene.add.circle(sx, sy, 30, 0xffd36b, 0.35).setScale(0.2);
        const orb = this.scene.add.circle(sx, sy, 13, 0xfff6d8).setStrokeStyle(4, 0xffb347).setScale(0.2);
        this.root.add([glow, orb]);
        await Promise.all([pose({ angle: -8, y: -18 }, 280, 'Sine.easeOut'), this.tw({ targets: [glow, orb], scale: finish ? 1.4 : 1, duration: ms(280), ease: 'Back.easeOut' })]);
        sfx.whoosh(this.scene);
        const castPose = this.canPose(hero, 'strike');
        this.setPose(hero, 'strike');
        await Promise.all([pose({ angle: castPose ? 0 : 12, y: -10 }, 120), this.tw({ targets: [glow, orb], x: tx, y: hy, duration: ms(220), ease: 'Sine.easeIn' })]);
        glow.destroy();
        orb.destroy();
        const sig = this.signatureOf(a);
        if (!(finish && sig && fx.has(sig.id)) && !fx.sprite(FX.magic, tx, hy, { width: 260 * k, hold: 220 }, speed)) {
          this.ring(tx, hy, 0xffd36b, k, speed);
          this.spark(tx, hy, 0xfff1c2, speed);
        }
      } else {
        await pose({ angle: -6, x: -6 }, 240);
        const mx = -tx + d * 70;
        const my = hy - 8;
        sfx.whoosh(this.scene);
        const shotPose = this.canPose(hero, 'strike');
        this.setPose(hero, 'strike');
        this.spark(mx, my, 0xfff1c2, speed);
        this.ring(mx, my, 0xffffff, 0.5, speed);
        await pose({ x: -24, angle: shotPose ? -4 : -16 }, 70);
        this.streak(mx, my, tx, hy, 0xe8f4ff, speed);
        await this.wait(ms(60));
      }
      contact(1.2);
      await this.wait(ms(finish ? 320 : 200));
      this.setPose(hero, null);
      await pose({ x: 0, y: 0, angle: 0 }, 260);
      return;
    }

    // 1 준비: 몸을 낮추고 뒤로 젖힘, 발밑 먼지
    const reach = 2 * SIDE_X - 84;
    this.dust(-tx + d * 10, PLATFORM_Y + 10, d, speed);
    await pose({ x: -12, angle: -14, sx: 1.06, sy: 0.9 }, 180);
    sfx.whoosh(this.scene);
    const color = this.sideColors[a];
    // 동작 그림(달리기·한 방·뛰어오르기, chessman-pose-*)이 있으면 실제로 달려가고 뛰어오름
    const himg = hero instanceof GameObjects.Image ? hero : null;
    const posed = !!himg && this.canPose(himg, 'run') && this.canPose(himg, 'strike');
    let to = style === 'rush' && !posed ? 2 * SIDE_X + 90 : reach;
    if (posed && himg) {
      const leap = style === 'smash' && this.canPose(himg, 'jump');
      himg.setAngle(0);
      if (leap) {
        // 2 뛰어오르기: 뛰는 그림으로 포물선을 그리며 상대 발판에 내려앉음
        this.setPose(himg, 'jump');
        this.afterimages(himg, crew, 340, color, speed);
        await Promise.all([
          this.tw({ targets: himg, x: bx + d * to, scaleX: sx0, scaleY: sy0, duration: ms(340), ease: 'Sine.easeInOut' }),
          this.tw({ targets: himg, y: by - 140, duration: ms(170), ease: 'Quad.easeOut' }).then(() => this.tw({ targets: himg, y: by, duration: ms(170), ease: 'Quad.easeIn' })),
        ]);
        this.dust(tx - d * 30, PLATFORM_Y + 10, -d, speed);
      } else {
        // 2 달려가기: 달리는 그림으로 빠르게 다가가며 발걸음마다 살짝 튐
        this.setPose(himg, 'run');
        this.afterimages(himg, crew, 230, color, speed);
        this.tw({ targets: himg, y: by - 9, duration: ms(58), yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
        await this.tw({ targets: himg, x: bx + d * to, scaleX: sx0, scaleY: sy0, duration: ms(230), ease: 'Quad.easeIn' });
      }
      // 3 한 방: 휘두르는 그림으로 바꾸고 체중을 실어 살짝 앞으로
      this.setPose(himg, 'strike');
      to += 12;
      await pose({ x: to }, 60, 'Quad.easeOut');
    } else {
      // 2 순간 돌진 (동작 그림이 없을 때): 몸이 앞으로 늘어나며 사라지고 → 지나간 길에 잔상 띠 → 상대 앞에 확 나타남.
      //   지팡이는 상대 머리 위에 나타나 잠깐 멈췄다 내리꽂고, 원반은 상대를 지나친 자리에 나타남
      const air = style === 'smash' ? -150 : 0;
      await this.blink(mover, crew, bx + d * to, by + air, d, color, speed, { sx: sx0, sy: sy0, lean: style === 'smash' ? -26 : style === 'rush' ? -10 : 10 });
      if (style === 'smash') {
        await this.wait(ms(110));
        await pose({ y: 0, sy: 1.14, sx: 0.92, angle: 30 }, 110, 'Quad.easeIn');
        this.dust(tx - d * 30, PLATFORM_Y + 10, -d, speed);
        this.tw({ targets: mover, scaleX: sx0 * 1.1, scaleY: sy0 * 0.88, duration: ms(70), yoyo: true });
      } else if (style === 'rush') {
        await this.wait(ms(160));
      } else {
        await pose({ x: to + 10, angle: 32 }, 70, 'Quad.easeIn');
      }
    }
    switch (style) {
      case 'sword':
        if (!fx.sprite(FX.slash, tx, hy - 6, { width: 310 * k, angle: 180 - d * 14, flipX: !flip, hold: 160 }, speed)) this.crescent(tx, hy, 78, -125, 35, d, 0xffe9a8, speed);
        break;
      case 'smash':
        if (!fx.sprite(FX.shockwave, tx, PLATFORM_Y + 4, { width: 340 * k, hold: 260 }, speed)) this.ring(tx, PLATFORM_Y + 8, 0x9be37a, 1.4 * k, speed);
        sfx.clack(this.scene, 1.3);
        if (!calm()) this.scene.cameras.main.shake(ms(finish ? 220 : 140), finish ? 0.009 : 0.005);
        break;
      case 'rush':
        if (!fx.sprite(FX.cross, tx, hy, { width: 280 * k, flipX: flip, hold: 200 }, speed)) this.streak(tx - d * 80, hy, tx + d * 80, hy, 0xffe08a, speed);
        break;
      case 'claw':
        if (!fx.sprite(FX.claw, tx, hy, { width: 250 * k, flipX: flip, hold: 200 }, speed)) {
          for (let i = 0; i < 3; i++) this.streak(tx + d * (-56 + i * 26), hy - 60 + i * 6, tx + d * (-6 + i * 26), hy + 50 + i * 6, 0xff6a3d, speed);
        }
        break;
      default:
        if (!fx.sprite(FX.thrust, tx - d * 20, hy, { width: 300 * k, flipX: flip, wipe: true, hold: 140 }, speed)) this.streak(tx - d * 90, hy + 6, tx + d * 70, hy - 4, 0xffffff, speed);
    }
    contact(style === 'smash' ? 1.6 : style === 'claw' ? 1.3 : 1.2);
    // 4 그 자세로 잠깐 멈춤 (만화 한 컷). 맞부딪침이면 서로 튕겨 나감
    if (finish) await this.wait(ms(300));
    else await pose({ x: to - (style === 'rush' && !posed ? -20 : 36), angle: posed ? 0 : -8 }, 140);
    // 5 제자리로: 동작 그림이 있으면 돌아서 달려 돌아감, 없으면 순간이동
    if (posed && himg) await this.runBack(himg, bx, by, speed);
    else await this.blink(mover, crew, bx, by, -d, color, speed, { sx: sx0, sy: sy0, lean: 0 });
  }

  /** 동작 그림 id (말 그림에 기록한 체스맨 id 기준) */
  private canPose(o: unknown, name: 'run' | 'strike' | 'jump'): boolean {
    const id = o instanceof GameObjects.Image ? (o.getData('chessman') as string | undefined) : undefined;
    return !!id && this.scene.textures.exists(`chessman-pose-${id}-${name}`);
  }

  /** 말 그림을 동작 그림으로 바꿈 (null = 서 있는 말 그림). 동작 그림은 말 그림과 높이가 같아 크기·발 위치가 그대로 */
  private setPose(o: unknown, name: 'run' | 'strike' | 'jump' | null): void {
    if (!(o instanceof GameObjects.Image)) return;
    const id = o.getData('chessman') as string | undefined;
    if (!id) return;
    const key = name ? `chessman-pose-${id}-${name}` : assetId.piece(id);
    if (this.scene.textures.exists(key)) o.setTexture(key);
  }

  /** 돌아서서 달려 제자리로 돌아간 뒤 다시 상대를 보고 섬 */
  private async runBack(o: GameObjects.Image, x: number, y: number, speed: number): Promise<void> {
    const ms = (n: number) => n / speed;
    o.setFlipX(!o.flipX).setAngle(0);
    this.setPose(o, 'run');
    this.tw({ targets: o, y: y - 8, duration: ms(70), yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
    await this.tw({ targets: o, x, duration: ms(280), ease: 'Quad.easeInOut' });
    o.setFlipX(!o.flipX).setPosition(x, y);
    this.setPose(o, null);
    await this.tw({ targets: o, scaleY: o.scaleY * 0.94, duration: ms(60), yoyo: true });
  }

  /** 달리는 동안 뒤에 남는 잔상 (같은 그림을 팀 색으로 칠해 흐리게) */
  private afterimages(o: GameObjects.Image, crew: GameObjects.Container, dur: number, color: number, speed: number): void {
    const n = 4;
    for (let k = 1; k <= n; k++) {
      this.scene.time.delayedCall((dur * k) / (n + 1) / speed, () => {
        if (!o.scene) return;
        const g = this.scene.add.image(o.x, o.y, o.texture.key).setOrigin(o.originX, o.originY).setScale(o.scaleX, o.scaleY).setFlipX(o.flipX).setAngle(o.angle).setTintFill(color).setAlpha(0.3);
        crew.addAt(g, Math.max(0, crew.getIndex(o)));
        this.scene.tweens.add({ targets: g, alpha: 0, duration: 220 / speed, onComplete: () => g.destroy() });
      });
    }
  }

  /**
   * 순간 돌진: 진행 방향으로 몸이 늘어나며 사라짐 → 지나간 길에 잔상 띠·바람 줄 → 도착점에 늘어난 채 나타나 제 모양으로 (약 0.2초).
   * 그림이 한 장뿐인 말을 움직일 때 만화·모바일 게임이 쓰는 방식
   */
  private async blink(o: GameObjects.Components.Transform, crew: GameObjects.Container, x: number, y: number, d: number, color: number, speed: number, f: { sx: number; sy: number; lean: number }): Promise<void> {
    const ms = (n: number) => n / speed;
    const vis = o as unknown as GameObjects.Components.Alpha;
    const [x0, y0] = [o.x, o.y];
    sfx.whoosh(this.scene);
    await this.tw({ targets: o, x: x0 + d * 26, scaleX: f.sx * 1.5, scaleY: f.sy * 0.82, alpha: 0, duration: ms(70), ease: 'Quad.easeIn' });
    // 지나간 길: 잔상 여러 장이 한꺼번에 놓였다가 사라짐 + 바람 줄
    if (o instanceof GameObjects.Image) {
      const n = 5;
      for (let k = 1; k <= n; k++) {
        const r = k / (n + 1);
        const g = this.scene.add.image(x0 + (x - x0) * r, y0 + (y - y0) * r, o.texture.key).setOrigin(o.originX, o.originY).setScale(f.sx * 1.25, f.sy * 0.92).setFlipX(o.flipX).setAngle(d * 8).setTintFill(color).setAlpha(0.12 + 0.3 * r);
        crew.addAt(g, Math.max(0, crew.getIndex(o)));
        this.scene.tweens.add({ targets: g, alpha: 0, scaleX: f.sx * 0.9, duration: ms(180 + k * 30), onComplete: () => g.destroy() });
      }
    }
    const parent = crew.parentContainer;
    const ox = parent ? parent.x : 0;
    const oy = PLATFORM_Y - 70 + (y - y0) * 0.5;
    const line = this.scene.add.graphics();
    for (let k = 0; k < 4; k++) line.lineStyle(k % 2 ? 2 : 4, 0xffffff, 0.75).lineBetween(ox + x0 + d * 20, oy - 46 + k * 30, ox + x - d * 30, oy - 46 + k * 30 + (k % 2 ? 6 : -4));
    this.root.add(line);
    this.scene.tweens.add({ targets: line, alpha: 0, duration: ms(200), onComplete: () => line.destroy() });
    o.setPosition(x - d * 30, y);
    if (o instanceof GameObjects.Image) o.setAngle(d * f.lean);
    vis.setAlpha(1);
    o.setScale(f.sx * 1.4, f.sy * 0.85);
    await this.tw({ targets: o, x, scaleX: f.sx, scaleY: f.sy, duration: ms(110), ease: 'Back.easeOut' });
  }

  /** 맞부딪침: 상대가 막아 불꽃이 튀고 둘 다 조금 밀림 (점수가 나오기 전이라 맞은 것처럼 보이지 않게) */
  private clash(t: 0 | 1, speed: number): void {
    const out = t === 0 ? -1 : 1;
    const x = (t === 0 ? -1 : 1) * SIDE_X - out * 46;
    const hy = PLATFORM_Y - 74;
    sfx.clack(this.scene, 1);
    if (!this.fx.sprite(FX.sparks, x, hy, { width: 180, angle: out * 25, hold: 90 }, speed)) this.spark(x, hy, 0xffffff, speed);
    const shield = this.scene.add.ellipse(x + out * 8, hy, 40, 130, 0x9fd8ff, 0.4).setStrokeStyle(5, 0xe6f6ff, 0.95).setScale(0.5);
    this.root.add(shield);
    this.scene.tweens.add({ targets: shield, scaleX: 1.1, scaleY: 1.1, alpha: 0, duration: 300 / speed, ease: 'Quad.easeOut', onComplete: () => shield.destroy() });
    this.fx.hitStop(60, speed);
    this.fx.punch(0.6, speed);
    const crew = this.crews?.[t];
    if (crew) this.scene.tweens.add({ targets: crew, x: out * 10, duration: 70 / speed, yoyo: true, onComplete: () => crew.setX(0) });
    const hero = this.heroes[t];
    if (hero) this.scene.tweens.add({ targets: hero, angle: out * 6, duration: 80 / speed, yoyo: true, onComplete: () => hero.setAngle(0) });
  }

  /**
   * 맞는 순간 묶음 (만화 게임풍): 폭발 그림·불꽃 + 맞은 쪽 반동 + 임팩트 프레임(흰 번쩍임·집중선) + 히트 스톱 + 화면 당김 + 효과음 글자
   */
  private smack(t: 0 | 1, power: number, speed: number, o: { word?: Word; impact?: boolean; sparks?: boolean; wordSize?: number }): void {
    const x = (t === 0 ? -1 : 1) * SIDE_X;
    const hy = PLATFORM_Y - 70;
    const out = t === 0 ? -1 : 1;
    // 때린 쪽 캐릭터의 전용 타격 효과가 있으면 그것이 주인공 (일반 폭발 대신)
    const sig = this.signatureOf((1 - t) as 0 | 1);
    const own = !!sig && this.fx.sprite(sig.id, x, hy, { width: 200 + power * 45, angle: out * 6, hold: 200 }, speed);
    if (sig?.word) o = { ...o, word: sig.word };
    if (o.impact && !own) this.fx.sprite(FX.impact, x, hy + 10, { width: 150 + power * 50, angle: out * 8, hold: 150 }, speed);
    if (o.sparks) this.fx.sprite(FX.sparks, x + out * 10, hy, { width: 190, angle: out * 20, hold: 90 }, speed);
    this.fx.impactFrame(x, hy, power, speed);
    this.hit(t, power, speed);
    // 결정타: 맞은 대표 캐릭터가 뒤로 크게 젖혀지며 밀려남 (그대로 흰 빛에 싸여 사라짐)
    const victim = this.heroes[t];
    if (victim) this.scene.tweens.add({ targets: victim, x: victim.x + out * 34, y: victim.y - 8, angle: out * 24, delay: 60 / speed, duration: 160 / speed, ease: 'Quad.easeOut' });
    this.fx.hitStop(50 + power * 40, speed);
    this.fx.punch(power, speed);
    if (o.word) this.fx.word(o.word, x - out * 40, hy - 70, o.wordSize ?? 170 + power * 30, speed, out * -10);
  }

  /** a쪽에서 주사위를 굴리는 캐릭터(또는 수문장)의 전용 타격 */
  private signatureOf(a: 0 | 1): ReturnType<typeof signature> | null {
    const f = this.fightersNow?.[a];
    if (!f) return null;
    const key = f.keeper ?? f.members.find((m) => m.roller)?.chessman ?? f.members[0]?.chessman;
    return key ? signature(key) : null;
  }

  /** 맞은 쪽: 하얗게 번쩍 + 바깥쪽으로 밀렸다 돌아옴 */
  private hit(t: 0 | 1, power: number, speed: number): void {
    const crew = this.crews?.[t];
    if (!crew) return;
    sfx.clack(this.scene, Math.min(1.4, power));
    const imgs = crew.list.filter((o): o is GameObjects.Image => o instanceof GameObjects.Image);
    imgs.forEach((o) => o.setTintFill(0xffffff));
    this.scene.time.delayedCall(70 / speed, () => imgs.forEach((o) => crew.alpha > 0 && (o.getData('shade') ? o.setTint(SHADE) : o.clearTint())));
    const out = t === 0 ? -1 : 1;
    this.scene.tweens.add({ targets: crew, x: out * 12 * power, duration: 55 / speed, yoyo: true, repeat: 1, onComplete: () => crew.setX(0) });
    const hero = this.heroes[t];
    if (hero) this.scene.tweens.add({ targets: hero, angle: out * 9 * power, duration: 70 / speed, yoyo: true, onComplete: () => hero.setAngle(0) });
  }

  /** 초승달 모양 베기 빛 (d = -1이면 좌우를 뒤집음). 각도는 도 단위 */
  private crescent(cx: number, cy: number, r: number, from: number, to: number, d: number, color: number, speed: number): void {
    const rad = (deg: number) => ((d > 0 ? deg : 180 - deg) * Math.PI) / 180;
    const ccw = d > 0 ? to < from : to > from;
    const g = this.scene.add.graphics({ x: cx, y: cy });
    for (const [w, c, a] of [
      [22, color, 0.25],
      [11, color, 0.7],
      [4, 0xffffff, 1],
    ] as const) {
      g.lineStyle(w, c, a).beginPath().arc(0, 0, r, rad(from), rad(to), ccw).strokePath();
    }
    this.root.add(g);
    this.scene.tweens.add({ targets: g, alpha: 0, scale: 1.18, duration: 300 / speed, delay: 50 / speed, onComplete: () => g.destroy() });
  }

  /** 곧은 빛 줄기 하나 */
  private streak(x0: number, y0: number, x1: number, y1: number, color: number, speed: number): void {
    const g = this.scene.add.graphics();
    g.lineStyle(16, color, 0.35).lineBetween(x0, y0, x1, y1);
    g.lineStyle(5, 0xffffff, 1).lineBetween(x0, y0, x1, y1);
    this.root.add(g);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 280 / speed, delay: 50 / speed, onComplete: () => g.destroy() });
  }

  /** 맞은 자리에서 사방으로 튀는 불꽃 */
  private spark(x: number, y: number, color: number, speed: number): void {
    const g = this.scene.add.graphics({ x, y });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.3;
      g.lineStyle(k % 2 ? 3 : 5, k % 2 ? color : 0xffffff, 1).lineBetween(Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a) * 40, Math.sin(a) * 40);
    }
    g.fillStyle(0xffffff, 0.9).fillCircle(0, 0, 12);
    g.setScale(0.5);
    this.root.add(g);
    this.scene.tweens.add({ targets: g, scale: 1.5, alpha: 0, duration: 260 / speed, ease: 'Quad.easeOut', onComplete: () => g.destroy() });
  }

  /** 퍼지는 둥근 충격파 (발판처럼 납작한 타원) */
  private ring(x: number, y: number, color: number, size: number, speed: number): void {
    const e = this.scene.add.ellipse(x, y, 120 * size, 70 * size).setStrokeStyle(8, color, 0.9).setScale(0.3);
    const core = this.scene.add.ellipse(x, y, 90 * size, 52 * size, 0xffffff, 0.6).setScale(0.3);
    this.root.add([e, core]);
    this.scene.tweens.add({ targets: e, scale: 1.4, alpha: 0, duration: 380 / speed, ease: 'Quad.easeOut', onComplete: () => e.destroy() });
    this.scene.tweens.add({ targets: core, scale: 1, alpha: 0, duration: 240 / speed, ease: 'Quad.easeOut', onComplete: () => core.destroy() });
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
  private layDice(side: SideRoll, at: 0 | 1): DieView[] {
    const cx = at === 0 ? -SIDE_X : SIDE_X;
    const gap = 10;
    const out = side.dice.map((_, i) => {
      const row = Math.floor(i / PER_ROW);
      const inRow = Math.min(PER_ROW, side.dice.length - row * PER_ROW);
      const x = cx + ((i % PER_ROW) - (inRow - 1) / 2) * (DIE + gap);
      const d = new DieView(this.scene, x, DICE_Y + row * (DIE + gap + 4), DIE, 6, this.fightersNow?.[at].dice);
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

  /** 판 사진에서 뺄 것: 굴리기 단추와 「화면을 누르면 빠르게」 안내 */
  get controls(): (GameObjects.Text | GameObjects.Container)[] {
    return [...(this.boostTag ? [this.boostTag] : []), ...(this.rollBtn?.box.active ? [this.rollBtn.box] : [])];
  }

  say(value: string): void {
    this.message.setText(value).setVisible(value !== '');
  }

  /** 결과 글 + 점수 아래 승리·패배 도장 (무효·결사 돌격은 양쪽 같은 도장) */
  async finish(value: string, speed = 1): Promise<void> {
    this.result.setText(value).setVisible(true);
    if (!this.lastRoll || this.stamps.length) return;
    const out = judgeBattle(this.lastRoll);
    const words: [string, string] | null =
      out.kind === 'win' ? (out.winner === 'attacker' ? ['승리', '패배'] : ['패배', '승리']) : out.kind === 'void' ? ['무효', '무효'] : out.kind === 'mutual-ruin' ? ['결사 돌격', '결사 돌격'] : null;
    if (!words) return;
    sfx.stamp(this.scene);
    haptics.buzz(40);
    // 이긴 쪽이 마지막 일격을 넣으면 진 쪽 캐릭터가 흰 빛으로 사라짐. 결사 돌격은 양쪽이 함께 사라짐
    const winner = words.indexOf('승리');
    const vanishLosers = () => words.forEach((w, i) => (w === '패배' || w === '결사 돌격') && this.vanish(i));
    // 큰 점수 차(7 이상 = 출발점으로 돌아가는 차이)로 이기면 이긴 쪽 긴 컷인. 마지막 일격은 팀원 모두가 함께 (합동 일격)
    const gap = Math.abs(this.lastRoll.attacker.total - this.lastRoll.defender.total);
    const strike =
      winner >= 0
        ? this.wait(240 / speed)
            .then(() => (gap >= 7 ? this.cutIn(winner as 0 | 1, true, speed) : undefined))
            .then(() => this.finalBlow(winner as 0 | 1, speed * 1.25))
        : this.wait(260);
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
    await strike;
    vanishLosers();
    await this.wait(300);
  }

  close(): void {
    this.open = false;
    this.setBoost(false);
    this.boostTag = null;
    this.board.setMinimapVisible(true);
    this.scene.tweens.add({ targets: this.root, alpha: 0, duration: 200, onComplete: () => this.root.setVisible(false).removeAll(true) });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((r) => this.scene.time.delayedCall(ms, r));
  }
}
