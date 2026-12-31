import { dieSize, PER_ROW, stageSpots, type StageSpots } from '../layout';
import { GameObjects, Scene } from 'phaser';
import { judgeBattle, type BattleRoll, type DiceSkin, type SideRoll } from '../../rules';
import { battleArtOf, fetchBattleArt, hitArt, trimArt } from '../battleArt';
import { bigId, sharpest, wantSharp } from '../sharpArt';
import { assetId } from '../assets';
import { calm } from '../calm';
import { faceTexture } from '../portrait';
import { sfx, type HitKind } from '../sfx';
import { haptics } from '../device';
import { drum, drumPress, ribbon, waxSeal } from '../chrome';
import { clutchOf, clutchText, type Clutch } from '../clutch';
import { GAME_W, TOP_H, type Rect } from '../layout';
import { COLOR, fitText, mix, onTop, pillLabel, text, onPress } from '../theme';
import { battleBackdrop, glow, type BattleGround } from './BattleBackdrop';
import { SHADE } from './BoardView';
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
/** 공격 모양마다 맞는 소리 */
export const HIT_KINDS: Record<AttackStyle, HitKind> = { sword: 'blade', claw: 'blade', magic: 'magic', smash: 'heavy', rush: 'heavy', jab: 'pierce', shot: 'pierce' };

/** 체스맨의 휘두르는 동작: 마물은 할퀴기, 기본형(무 속성)은 찌르기, 나머지는 속성마다 (BattleStage AttackStyle) */
/** 총·활을 든 캐릭터는 달려들지 않고 제자리에서 쏨 */
const SHOOTERS = new Set(['vivian', 'trainee-scout', 'trainee-archer']);

export function attackStyleOf(id: string): AttackStyle {
  const def = chessman(id);
  if (SHOOTERS.has(def.id)) return 'shot';
  if (def.tier === 'monster') return 'claw';
  return ({ sword: 'sword', cup: 'magic', wand: 'smash', disk: 'rush', none: 'jab' } as const)[def.attribute];
}

const SIDE_X = 178;
const PLATFORM_R = 152;
/** 발판을 비스듬히 본 비율과 두께 */
const PLATFORM_SQUASH = 0.4;
const PILLAR = 46;
/** 달려가 멈추는 거리: 상대 바로 앞 */
const REACH = 2 * SIDE_X - 172;
const SCORE_X = 158;

/** 점수는 두 자리 (00부터) */
/** 전투 빨리 보기 배율 */
export const BATTLE_BOOST = 3;
const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0');

/**
 * 전투 무대 (연출 순서는 원작 구동 화면 기준 — docs/reference-analysis.md 2-2절. 2026-12-31부터 화면을 가득 채움 — docs/direction.md):
 * 싸우는 자리의 풍경이 크게 당겨지고, 양쪽 발판이 솟아올라 팀원들이 크게 서고, 위에 VS와 양쪽 점수(00부터).
 * 굴림: 모든 주사위가 1로 놓임 → 굴리기 단추를 누름(공격 쪽이 사람일 때, 아니면 저절로) → 공격 쪽 캐릭터가 달려들어 벰 → 공격 쪽 주사위가 함께 구르다 왼쪽부터 하나씩 멈춤
 * → 다 멈추면 점수가 보정까지 더한 최종값으로 한 번에 바뀜 → 방어 쪽도 같게 → 점수 아래 승리·패배, 진 쪽 캐릭터는 흰 빛으로 사라짐.
 */
export class BattleStage {
  /** 배경까지 모두 담은 층 (화면 자리 그대로) */
  readonly layer: GameObjects.Container;
  /** 무대 (가운데가 0,0, 화면에 맞춰 줄임) */
  private root: GameObjects.Container;
  private back: GameObjects.Container;
  /** 이 싸움의 자리 (무대가 열릴 때 화면 높이로 정함) */
  private at: StageSpots = stageSpots(0);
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
  /** 무대가 닫힐 때 (판을 다시 만질 수 있게) */
  onClose: (() => void) | null = null;
  /** 전투 늘 빠르게 [제안 2026-12-19]: 켜져 있으면 전투 창이 처음부터 빨리 보기로 열림 (설정·판 메뉴) */
  alwaysFast = false;
  open = false;

  constructor(private scene: Scene) {
    this.back = scene.add.container(0, 0);
    this.root = scene.add.container(0, 0);
    // 판과 플레이어 줄 위, 창과 알림(290 이상) 아래
    this.layer = scene.add.container(0, 0, [this.back, this.root]).setDepth(200).setVisible(false);
    this.fx = new BattleFx(scene, this.root);
  }

  /** 무대를 이 자리에 맞춤 (카드 고르는 칸이 올라오면 줄어듦) */
  fit(area: Rect): void {
    const scale = Math.min(1, area.h / this.at.h);
    this.fx.base = scale;
    this.root.setPosition(area.x + area.w / 2, area.y + area.h / 2).setScale(scale);
  }

  /** ground = 싸우는 자리의 맵 그림, view = 싸움터 풍경 그림 (있으면 이것을 씀) */
  show(attacker: Fighter, defender: Fighter, title: string, ground: BattleGround | null, view?: string): void {
    const sc = this.scene;
    sc.tweens.killTweensOf(this.layer);
    this.root.removeAll(true);
    this.back.removeAll(true);
    this.dice = [];
    this.details = [];
    this.stamps = [];
    this.sideColors = [attacker.color, defender.color];
    this.lastRoll = null;
    this.manual = attacker.human;
    this.at = stageSpots(sc.scale.height - TOP_H);
    this.fit({ x: 0, y: TOP_H, w: GAME_W, h: sc.scale.height - TOP_H });
    this.layer.setVisible(true).setAlpha(1);

    this.back.add(battleBackdrop(sc, GAME_W, TOP_H, sc.scale.height - TOP_H, ground, this.sideColors, view));
    const dim = sc.add.rectangle(0, TOP_H, GAME_W, sc.scale.height - TOP_H, 0x000000, 0.001).setOrigin(0).setInteractive();
    this.back.add(dim);
    // 전투 빨리 보기: 굴리기 단추가 아닌 곳을 누르면 켜고, 다시 누르면 끔
    this.boosted = false;
    onPress(dim, () => this.setBoost(!this.boosted));
    // 위 제목줄: 붉은 군기 띠 위 연대기 문장
    this.root.add(ribbon(sc, 690, 50, 0x8c2f24).setPosition(0, this.at.titleY));
    this.root.add(fitText(text(sc, 0, this.at.titleY, title, 21, '#fff3d6', { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 4 }).setOrigin(0.5), 560));
    // 양쪽 점수: 진영 색 육각 판 위 두 자리 숫자
    this.scores = [-1, 1].map((sgn) => {
      const x = sgn * SCORE_X;
      const color = sgn < 0 ? attacker.color : defender.color;
      const hex = [30, 90, 150, 210, 270, 330].map((d) => ({ x: Math.cos((d * Math.PI) / 180), y: Math.sin((d * Math.PI) / 180) }));
      const plate = sc.add.graphics({ x, y: this.at.scoreY });
      const at = (r: number, dy = 0) => hex.map((p) => ({ x: p.x * r * 1.08, y: p.y * r + dy }));
      plate.fillStyle(0x000000, 0.45).fillPoints(at(84, 7), true);
      plate.fillStyle(COLOR.brass, 1).fillPoints(at(84), true);
      plate.fillStyle(mix(color, 0x000000, 0.35), 1).fillPoints(at(77), true);
      plate.fillStyle(0x1c1016, 0.92).fillPoints(at(68), true);
      plate.lineStyle(3, mix(color, 0xffffff, 0.35), 1).strokePoints(at(68), true);
      const t = text(sc, x, this.at.scoreY, '00', 82, '#ffffff', { fontStyle: '900', stroke: '#2a1206', strokeThickness: 10 }).setOrigin(0.5);
      this.root.add([plate, t]);
      return t;
    }) as [GameObjects.Text, GameObjects.Text];
    const vs = text(sc, 0, this.at.scoreY, 'VS', 62, '#ffd257', { fontStyle: '900 italic', stroke: '#7a1410', strokeThickness: 12 }).setOrigin(0.5).setShadow(0, 6, '#1a0404', 0, true, true).setScale(3).setAlpha(0);
    this.root.add(vs);

    this.styles = [attacker.style, defender.style];
    this.fightersNow = [attacker, defender];
    // 아직 못 받은 그림이 있으면 이 싸움 것부터, 그중에서도 달려 나가는(주사위를 굴리는) 체스맨 먼저
    const crew = [attacker, defender].flatMap((f) => f.members).sort((a, b) => Number(b.roller) - Number(a.roller));
    const keepers = [attacker, defender].flatMap((f) => (f.keeper ? [bigId(f.keeper), hitArt(f.keeper)] : []));
    const art = [...keepers, ...battleArtOf(crew.map((m) => m.chessman))];
    // 앞의 싸움에서 쓴 그림이 많이 쌓였으면 오래된 것부터 내림
    trimArt(this.scene, art);
    void fetchBattleArt(this.scene, art);
    // 끼어드는 얼굴에 쓰는 또렷한 카드 그림
    for (const m of crew) wantSharp(this.scene, assetId.card(m.chessman), () => undefined);
    this.cutDone = [false, false];
    this.supports = [null, null];
    this.crews = [this.platform(attacker, -SIDE_X, '공격', true), this.platform(defender, SIDE_X, '방어', false)];
    // 주사위를 굴리는 팀원(또는 수문장)이 맨 마지막에 들어 있음
    this.heroes = this.crews.map((c) => (c.last as unknown as GameObjects.Components.Transform | null) ?? null) as [GameObjects.Components.Transform | null, GameObjects.Components.Transform | null];
    this.root.bringToTop(vs);
    // 양쪽이 마주 선 순간 VS가 꽂힘
    sc.tweens.add({ targets: vs, scale: 1, alpha: 1, duration: 190, delay: 230, ease: 'Cubic.easeIn', onComplete: () => this.open && (sfx.slam(sc, 0.35), this.fx.punch(0.5, 1), this.ring(0, this.at.scoreY, 0xffd257, 1.1, 1)) });
    // 서 있는 동안 숨쉬기
    this.crews.forEach((c, i) => !calm() && sc.tweens.add({ targets: c, scaleY: 1.014, duration: 1150 + i * 170, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));

    this.rollBtn = this.makeRollButton();
    this.message = text(sc, 0, this.at.cueY, '', 26, '#ffffff', { fontStyle: 'bold', align: 'center', backgroundColor: '#1c120ae6', padding: { x: 16, y: 9 }, wordWrap: { width: 560, useAdvancedWrap: true } }).setOrigin(0.5, 0).setVisible(false);
    this.result = text(sc, 0, this.at.sayY, '', 32, '#fff3d6', { fontStyle: '900', align: 'center', stroke: '#1a0e06', strokeThickness: 7, backgroundColor: '#1c120ae6', padding: { x: 18, y: 12 }, wordWrap: { width: 660, useAdvancedWrap: true } }).setOrigin(0.5, 0);
    this.result.setVisible(false);
    this.root.add([this.message, this.result]);
    // 아래 오른쪽 작은 안내: 「빠르게 ▶▶」 ↔ 「▶▶ 3배 · 누르면 보통」
    this.boostTag = text(sc, 346, this.at.h / 2 - 6, '', 18, '#ffe7b8', { fontStyle: 'bold', backgroundColor: '#1c120acc', padding: { x: 11, y: 7 } }).setOrigin(1, 1);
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
      const w = 330;
      const t = text(this.scene, 0, 0, say, 24, '#2a1a0c', { fontStyle: 'bold', align: 'center', lineSpacing: 4, wordWrap: { width: w - 28, useAdvancedWrap: true } }).setOrigin(0.5);
      const h = t.height + 24;
      const g = this.scene.add.graphics();
      g.fillStyle(0xfff3d6, 0.97).fillRoundedRect(-w / 2, -h / 2, w, h, 14).fillTriangle(-12, -h / 2 + 1, 12, -h / 2 + 1, 0, -h / 2 - 14);
      g.lineStyle(3, this.sideColors[side], 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
      const x = (side ? 1 : -1) * SIDE_X;
      const b = this.scene.add.container(x, this.at.diceY - 30 + h / 2, [g, t]).setAlpha(0).setScale(0.8);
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
    this.boostTag?.setText(this.boosted ? `▶▶ ${BATTLE_BOOST}배 · 누르면 보통` : '누르면 빠르게 ▶▶').setColor(this.boosted ? '#ffd257' : '#ffe7b8');
  }

  /** 솟아오르는 발판 + 그 위에 선 팀원(또는 수문장) + 이름띠. 캐릭터 묶음을 돌려줌 */
  private platform(f: Fighter, x: number, role: string, faceRight: boolean): GameObjects.Container {
    const sc = this.scene;
    const box = sc.add.container(x, 0);
    const g = sc.add.graphics();
    const hexAt = (dy: number, r: number) => [0, 60, 120, 180, 240, 300].map((d) => ({ x: r * Math.cos((d * Math.PI) / 180), y: this.at.floorY + dy + r * PLATFORM_SQUASH * Math.sin((d * Math.PI) / 180) }));
    const top = hexAt(0, PLATFORM_R);
    const low = hexAt(PILLAR, PLATFORM_R);
    g.fillStyle(0x000000, 0.5).fillEllipse(0, this.at.floorY + PILLAR + 26, PLATFORM_R * 2.3, PLATFORM_R * 0.95);
    // 옆면 세 쪽: 빛을 받는 쪽부터 어두운 쪽
    const lit = faceRight ? [0x4a4238, 0x6d6252, 0x8a7d68] : [0x8a7d68, 0x6d6252, 0x4a4238];
    [0, 1, 2].forEach((k) => g.fillStyle(lit[k], 1).fillPoints([top[k], top[k + 1], low[k + 1], low[k]], true));
    // 옆면을 두른 진영 색 띠
    [0, 1, 2].forEach((k) => {
      const [a, b] = [top[k], top[k + 1]];
      g.fillStyle(mix(f.color, 0x000000, k === 1 ? 0.05 : 0.25), 1).fillPoints([{ x: a.x, y: a.y + 13 }, { x: b.x, y: b.y + 13 }, { x: b.x, y: b.y + 29 }, { x: a.x, y: a.y + 29 }], true);
    });
    g.lineStyle(4, 0x17100c, 1).strokePoints([top[0], top[1], top[2], top[3], low[3], low[2], low[1], low[0]], true);
    g.fillStyle(0xa79a83, 1).fillPoints(top, true);
    g.fillStyle(0xc4b79d, 1).fillPoints(hexAt(-1, PLATFORM_R * 0.9), true);
    g.fillStyle(mix(f.color, 0x201410, 0.45), 1).fillPoints(hexAt(0, PLATFORM_R * 0.74), true);
    g.lineStyle(5, mix(f.color, 0xffffff, 0.3), 1).strokePoints(hexAt(0, PLATFORM_R * 0.74), true);
    g.lineStyle(4, 0x17100c, 1).strokePoints(top, true);
    box.add([g, glow(sc, 0, this.at.floorY - 6, PLATFORM_R * 2, PLATFORM_R * 0.9, mix(f.color, 0xffffff, 0.35), 0.55)]);
    this.pendingSupport = null;
    const crew = sc.add.container(0, 0, this.fighters(f, faceRight));
    this.supports[faceRight ? 0 : 1] = this.pendingSupport;
    // 말 그림은 모두 왼쪽을 보고 그려져 있어, 왼쪽(공격) 발판의 캐릭터는 뒤집어 서로 마주 보게
    if (faceRight) crew.each((o: GameObjects.GameObject) => o instanceof GameObjects.Image && o.setFlipX(true));
    box.add(crew);
    const label = fitText(text(sc, 0, this.at.floorY + PLATFORM_R * PLATFORM_SQUASH + PILLAR + 22, `${role} · ${f.name}`, 21, '#ffffff', { fontStyle: '800', backgroundColor: '#' + mix(f.color, 0x000000, 0.25).toString(16).padStart(6, '0'), padding: { x: 14, y: 6 } }).setOrigin(0.5), 336, 15);
    box.add(label);
    this.root.add(box);
    // 발판이 솟고, 인물은 바깥에서 뛰어들어 섬
    const out = faceRight ? -1 : 1;
    box.setAlpha(0).setY(110);
    sc.tweens.add({ targets: box, y: 0, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    crew.setX(out * 330);
    sc.tweens.add({ targets: crew, x: 0, duration: 260, delay: 60, ease: 'Cubic.easeOut', onComplete: () => this.open && this.dust(x, this.at.floorY + 14, -out, 1) });
    return crew;
  }

  private fighters(f: Fighter, faceRight: boolean): GameObjects.GameObject[] {
    const out: GameObjects.GameObject[] = [];
    if (f.keeper && this.scene.textures.exists(f.keeper)) {
      const img = this.scene.add.image(0, this.at.floorY + 18, sharpest(this.scene, f.keeper)).setOrigin(0.5, 0.92);
      img.setScale(this.at.heroH / img.height);
      return [img];
    }
    if (f.members.length === 0) {
      const r = 104;
      out.push(this.scene.add.polygon(0, this.at.chestY + 40, [r, 0, 2 * r, r, r, 2 * r, 0, r], f.attrColor).setStrokeStyle(6, 0x2a0a06));
      out.push(text(this.scene, 0, this.at.chestY + 40, f.short.slice(0, 2), 58, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      return out;
    }
    const roller = f.members.find((m) => m.roller) ?? f.members[0];
    const others = f.members.filter((m) => m !== roller);
    // 나머지 팀원은 대표 뒤, 바깥쪽부터 (상대 쪽은 비워 둠)
    const back = faceRight ? -1 : 1;
    const spots = others.length === 2 ? [{ x: back * 108, y: -30 }, { x: back * -72, y: -52 }] : [{ x: back * 100, y: -34 }];
    // 그림자는 어둡게. 맞을 때 번쩍인 뒤에도 돌아오게 그림에 적어 둠
    const tint = (list: GameObjects.GameObject[], color: number | null) => {
      const c = f.shade ? SHADE : color;
      if (c !== null) for (const o of list) if (o instanceof GameObjects.Image) o.setTint(c).setData('tint', c);
      return list;
    };
    others.forEach((m, i) => {
      const fig = tint(this.figure(m.chessman, spots[i].x, this.at.floorY + spots[i].y, this.at.mateH, 1), 0xa49cb4);
      if (m.slot === 'intellect' && fig[0] instanceof GameObjects.Image) this.pendingSupport = fig[0];
      out.push(...fig);
    });
    out.push(...tint(this.figure(roller.chessman, 0, this.at.floorY + 18, this.at.heroH, 1), null));
    return out;
  }

  private figure(id: string, x: number, y: number, h: number, alpha: number): GameObjects.GameObject[] {
    const key = sharpest(this.scene, assetId.piece(id));
    if (this.scene.textures.exists(key)) {
      const img = this.scene.add.image(x, y, key).setOrigin(0.5, 0.92).setAlpha(alpha).setData('chessman', id).setData('still', key);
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
    this.setScore(0, 0, 0);
    this.setScore(1, 0, 0);
    const sides = [r.attacker, r.defender] as const;
    const views = sides.map((side, i) => this.layDice(side, i as 0 | 1));
    await this.wait(260 / speed);
    await this.pressRoll(speed);
    // 공격 쪽: 컷인 → 대표 캐릭터가 휘두름 → 주사위 → (지력 자리가 점수를 보탬)
    await this.cutIn(0, false, speed);
    await this.attack(0, speed);
    await this.wait(140 / speed);
    const clutch = clutchOf(r);
    for (let i = 0; i < 2; i++) {
      // 방어 쪽: 컷인 → 막는 자세로 주사위
      if (i === 1) {
        await this.cutIn(1, false, speed);
        this.guard(speed);
      }
      const last = i === 1 && clutch ? views[i].length - 1 : -1;
      // 하나씩 차례로 멈춤. 주사위가 많으면 사이를 줄여 1.4초 안에 모두 멈춤
      const beat = Math.min(280, 1400 / Math.max(1, views[i].length - 1));
      await Promise.all(views[i].map((d, k) => (k === last ? undefined : d.tumble(sides[i].dice[k], (620 + k * beat) / speed, d.size, k === 0, { pitch: k }))));
      if (clutch && last >= 0) await this.clutchRoll(views[i][last], sides[i].dice[last], clutch, speed);
      await this.wait(200 / speed);
      await this.scoreUp(i as 0 | 1, sides[i], speed);
      await this.wait((i === 0 ? 360 : 260) / speed);
    }
    this.drawDetails(r);
  }

  /**
   * 승부를 가르는 마지막 주사위 [제안 2026-12-31]: 둘레가 어두워지고, 그 주사위만 크게 나와 천천히 구름.
   * 위에는 몇이 나와야 하는지, 아래에는 여섯 눈 가운데 이기는 눈이 밝게. 심장 소리가 함께 뜀
   */
  private async clutchRoll(die: DieView, value: number, c: Clutch, speed: number): Promise<void> {
    const sc = this.scene;
    const ms = (n: number) => n / speed;
    const [cx, cy] = [0, this.at.diceY - 40];
    const dim = sc.add.rectangle(0, 0, 1600, 2400, 0x07040c, 1).setAlpha(0);
    const lamp = glow(sc, cx, cy + 10, 520, 420, 0xffc46b, 0);
    const color = this.sideColors[1];
    const band = sc.add.graphics();
    band.fillStyle(0x000000, 0.72).fillRect(-400, cy - 246, 800, 78);
    band.fillStyle(mix(color, 0xffffff, 0.2), 1).fillRect(-400, cy - 246, 800, 4).fillRect(-400, cy - 172, 800, 4);
    const line = fitText(text(sc, 0, cy - 207, clutchText(c, this.fightersNow?.[1].short ?? '방어'), 38, '#ffe9a8', { fontStyle: '900', stroke: '#2a0e06', strokeThickness: 8 }).setOrigin(0.5), 660);
    // 여섯 눈: 이기는 눈은 금빛 테, 비기는 눈은 푸른 테, 지는 눈은 어둡게
    const small = 62;
    const faces = [1, 2, 3, 4, 5, 6].map((v) => {
      const x = (v - 3.5) * (small + 16);
      const tone = v >= c.need ? 0xffd257 : v === c.tie ? 0x7fc8ff : null;
      const box = sc.add.container(x, cy + 178);
      if (tone !== null) box.add(sc.add.rectangle(0, 0, small + 12, small + 12, tone, 1));
      box.add(new DieView(sc, 0, 0, small, 6, die.skin).face(v));
      return box.setAlpha(tone === null ? 0.34 : 1);
    });
    const guide = sc.add.container(0, 0, [band, line, ...faces]).setAlpha(0);
    const big = new DieView(sc, die.x, die.y, 150, 6, die.skin);
    big.setScale(die.size / big.size);
    die.setVisible(false);
    this.root.add([dim, lamp, guide, big]);
    sfx.whoosh(sc);
    sc.tweens.add({ targets: dim, alpha: 0.84, duration: ms(180) });
    sc.tweens.add({ targets: lamp, alpha: 0.5, duration: ms(260) });
    sc.tweens.add({ targets: guide, alpha: 1, duration: ms(180) });
    if (!calm()) sc.tweens.add({ targets: this.root, scale: this.fx.base * 1.05, duration: ms(1700), ease: 'Sine.easeInOut' });
    await this.tw({ targets: big, x: cx, y: cy, scale: 1, duration: ms(240), ease: 'Back.easeOut' });
    sfx.heart(sc, ms(1300));
    haptics.buzz([18, 130, 18, 240, 18, 130, 18]);
    await big.tumble(value, ms(1500), 112, true, { pitch: 8 });
    const win = value >= c.need;
    const hit = faces[value - 1];
    faces.forEach((f, i) => i !== value - 1 && f.setAlpha(0.2));
    sc.tweens.add({ targets: hit, scale: 1.3, duration: ms(130), yoyo: true });
    this.ring(cx, cy, win ? 0xffd257 : value === c.tie ? 0x7fc8ff : 0xff6a5a, 2.4, speed);
    sfx.slam(sc, 0.8);
    haptics.buzz(60);
    this.fx.punch(1.2, speed);
    await this.wait(ms(430));
    sc.tweens.killTweensOf(this.root);
    sc.tweens.add({ targets: this.root, scale: this.fx.base, duration: ms(200) });
    sc.tweens.add({ targets: [dim, lamp, guide], alpha: 0, duration: ms(200) });
    await this.tw({ targets: big, x: die.x, y: die.y, scale: die.size / big.size, duration: ms(220), ease: 'Cubic.easeInOut' });
    die.face(value).setVisible(true);
    for (const o of [dim, lamp, guide, big]) o.destroy();
  }

  /** 카드로 바뀐 결과를 바로 보여 줌 (주사위 다시 그림, 점수는 최종값) */
  update(r: BattleRoll): void {
    this.clearDice();
    this.lastRoll = r;
    [r.attacker, r.defender].forEach((side, i) => {
      this.layDice(side, i as 0 | 1).forEach((d, k) => d.face(side.dice[k], side.removed.includes(k)));
      this.setScore(i, side.total, 0.3);
    });
    this.drawDetails(r);
  }

  /** 점수 바꾸기. slam > 0이면 그 세기로 꽂힘 (커졌다 제자리로, 고리와 쾅 소리) */
  private setScore(i: number, v: number, slam: number): void {
    const t = this.scores[i];
    const text = pad2(v);
    t.setText(text).setFontSize(text.length > 2 ? 60 : 82);
    if (!slam) return;
    const x = (i === 0 ? -1 : 1) * SCORE_X;
    this.scene.tweens.killTweensOf(t);
    this.scene.tweens.add({ targets: t, scale: { from: 1.5 + slam * 0.7, to: 1 }, alpha: { from: 0.4, to: 1 }, duration: 190, ease: 'Cubic.easeIn' });
    this.scene.time.delayedCall(150, () => {
      if (!this.open) return;
      sfx.slam(this.scene, slam);
      this.ring(x, this.at.scoreY, mix(this.sideColors[i], 0xffffff, 0.4), 1 + slam * 0.8, 1);
      this.fx.punch(0.3 + slam * 0.6, 1);
    });
  }

  /** VS 아래 둥근 굴리기 단추 (처음엔 숨김) */
  private makeRollButton(): { box: GameObjects.Container; disc: GameObjects.Arc } {
    // 전쟁 북 위에 흰 주사위 (테마 A안)
    const ring = this.scene.add.circle(0, 0, 78, 0xffd166, 0.35);
    const { parts, hit: disc } = drum(this.scene, 60);
    const die = new DieView(this.scene, 0, -17, 42, 6, this.fightersNow?.[0].dice);
    const label = pillLabel(this.scene, 0, 60, '굴리기', 25);
    const box = this.scene.add.container(0, this.at.rollY, [ring, ...parts, die, ...label]).setVisible(false);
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
            const card = sharpest(this.scene, assetId.card(m.chessman));
            return { texture: this.scene.textures.exists(card) ? card : assetId.piece(m.chessman), chessman: m.chessman, name: personalName(chessman(m.chessman).name) };
          });
    const long = force || f.hero;
    await playCutIn(this.scene, this.root, { faces, color: f.color, side: i, long, width: GAME_W, y: this.at.chestY - 20, speed: long ? speed : speed * 1.1 });
  }

  /**
   * 점수: 주사위 합 → (3인 팀이면) 지력 자리 팀원이 빛을 쏘아 「+지력」을 보탬 → 남은 보정까지 더한 최종값.
   * 지력 자리가 없거나 고정값이면 원작처럼 최종값으로 한 번에
   */
  private async scoreUp(i: 0 | 1, side: SideRoll, speed: number): Promise<void> {
    const support = this.supports[i];
    const sum = side.dice.reduce((a, v, k) => a + (side.removed.includes(k) ? 0 : v), 0);
    if (!support || side.intellect <= 0 || side.fixed !== null) {
      this.setScore(i, side.total, 0.7);
      return;
    }
    this.setScore(i, sum, 0.35);
    await this.wait(260 / speed);
    // 지력 자리 팀원이 뛰며 빛 구슬을 점수로 보냄
    const crewX = (i === 0 ? -1 : 1) * SIDE_X;
    const sx = crewX + support.x;
    const sy = support.y - support.displayHeight * 0.7;
    this.scene.tweens.add({ targets: support, y: support.y - 30, duration: 120 / speed, yoyo: true });
    const orb = this.scene.add.circle(sx, sy, 20, 0xfff1c2).setStrokeStyle(7, 0x7fd0ff);
    const label = text(this.scene, Math.max(-280, Math.min(280, sx)), sy - 44, `+${side.intellect} 지력`, 34, '#bfe8ff', { fontStyle: 'bold', stroke: '#0b2238', strokeThickness: 8 }).setOrigin(0.5);
    this.root.add([orb, label]);
    sfx.whoosh(this.scene);
    this.scene.tweens.add({ targets: label, y: sy - 110, alpha: { from: 1, to: 0 }, duration: 900 / speed, ease: 'Quad.easeOut', onComplete: () => label.destroy() });
    await this.tw({ targets: orb, x: (i === 0 ? -1 : 1) * SCORE_X, y: this.at.scoreY, duration: 360 / speed, ease: 'Sine.easeIn' });
    orb.destroy();
    this.ring((i === 0 ? -1 : 1) * SCORE_X, this.at.scoreY, 0x7fd0ff, 1.5, speed);
    this.setScore(i, sum + side.intellect, 0.6);
    if (side.total !== sum + side.intellect) {
      await this.wait(300 / speed);
      this.setScore(i, side.total, 0.7);
    }
  }

  /** 방어 쪽: 대표 캐릭터가 막는 자세(뒤로 살짝 기울고 앞에 빛 방패) */
  private guard(speed: number): void {
    const hero = this.heroes[1];
    if (this.fx.sprite(FX.shield, SIDE_X - 118, this.at.chestY + 14, { width: 330, hold: 1500, alpha: 0.55 }, speed)) {
      if (hero) this.scene.tweens.add({ targets: hero, angle: 6, duration: 160 / speed, yoyo: true, hold: 1300 / speed });
      return;
    }
    const shield = this.scene.add.ellipse(SIDE_X - 118, this.at.chestY + 14, 90, 310, 0x9fd8ff, 0.35).setStrokeStyle(9, 0xe6f6ff, 0.9).setScale(0.3, 0.6).setAlpha(0);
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
    const spot = (k: number) => ({ x: d * (REACH - 104 - k * 78), y: this.at.floorY + 6 - k * 22 });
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
      const p = this.scene.add.ellipse(x - d * k * 26, y, 64 - k * 11, 30 - k * 5, 0xd9c7a3, 0.8);
      this.root.add(p);
      this.scene.tweens.add({ targets: p, x: p.x - d * 76, y: y - 20, scale: 1.8, alpha: 0, duration: 380 / speed, delay: (k * 40) / speed, ease: 'Quad.easeOut', onComplete: () => p.destroy() });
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
    const hy = this.at.chestY;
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
    const contact = (power: number) => (finish ? this.smack(t, joint ? 2 : power, speed, { impact: true, sparks: style !== 'magic', wordSize: joint ? 380 : undefined }) : this.clash(t, speed));
    const fx = this.fx;
    const flip = d < 0;
    const k = finish ? 1 : 0.8;

    // 원거리: 성배(마법)는 빛 구슬, 총·활은 탄환. 제자리에서 쏨
    if (style === 'magic' || style === 'shot') {
      if (style === 'magic') {
        const sx = -tx + d * 66;
        const sy = this.at.chestY - this.at.heroH * 0.22;
        const halo = this.scene.add.circle(sx, sy, 62, 0xffd36b, 0.35).setScale(0.2);
        const orb = this.scene.add.circle(sx, sy, 27, 0xfff6d8).setStrokeStyle(8, 0xffb347).setScale(0.2);
        this.root.add([halo, orb]);
        await Promise.all([pose({ angle: -8, y: -36 }, 280, 'Sine.easeOut'), this.tw({ targets: [halo, orb], scale: finish ? 1.4 : 1, duration: ms(280), ease: 'Back.easeOut' })]);
        sfx.whoosh(this.scene);
        const castPose = this.canPose(hero, 'strike');
        this.setPose(hero, 'strike');
        await Promise.all([pose({ angle: castPose ? 0 : 12, y: -20 }, 120), this.tw({ targets: [halo, orb], x: tx, y: hy, duration: ms(220), ease: 'Sine.easeIn' })]);
        halo.destroy();
        orb.destroy();
        const sig = this.signatureOf(a);
        if (!(finish && sig && fx.has(sig.id)) && !fx.sprite(FX.magic, tx, hy, { width: 460 * k, hold: 220 }, speed)) {
          this.ring(tx, hy, 0xffd36b, k * 1.8, speed);
          this.spark(tx, hy, 0xfff1c2, speed);
        }
      } else {
        await pose({ angle: -6, x: -12 }, 240);
        const mx = -tx + d * 134;
        const my = hy - 16;
        sfx.whoosh(this.scene);
        const shotPose = this.canPose(hero, 'strike');
        this.setPose(hero, 'strike');
        this.spark(mx, my, 0xfff1c2, speed);
        this.ring(mx, my, 0xffffff, 0.9, speed);
        await pose({ x: -44, angle: shotPose ? -4 : -16 }, 70);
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
    this.dust(-tx + d * 18, this.at.floorY + 10, d, speed);
    await pose({ x: -26, angle: -12, sx: 1.06, sy: 0.9 }, 180);
    sfx.whoosh(this.scene);
    const color = this.sideColors[a];
    // 동작 그림(달리기·한 방·뛰어오르기, chessman-pose-*)이 있으면 실제로 달려가고 뛰어오름
    const himg = hero instanceof GameObjects.Image ? hero : null;
    const posed = !!himg && this.canPose(himg, 'run') && this.canPose(himg, 'strike');
    let to = style === 'rush' && !posed ? 2 * SIDE_X + 130 : REACH;
    if (posed && himg) {
      const leap = style === 'smash' && this.canPose(himg, 'jump');
      himg.setAngle(0);
      if (leap) {
        // 2 뛰어오르기: 뛰는 그림으로 포물선을 그리며 상대 발판에 내려앉음
        this.setPose(himg, 'jump');
        this.afterimages(himg, crew, 340, color, speed);
        await Promise.all([
          this.tw({ targets: himg, x: bx + d * to, scaleX: sx0, scaleY: sy0, duration: ms(340), ease: 'Sine.easeInOut' }),
          this.tw({ targets: himg, y: by - 230, duration: ms(170), ease: 'Quad.easeOut' }).then(() => this.tw({ targets: himg, y: by, duration: ms(170), ease: 'Quad.easeIn' })),
        ]);
        this.dust(tx - d * 56, this.at.floorY + 14, -d, speed);
      } else {
        // 2 달려가기: 달리는 그림으로 빠르게 다가가며 발걸음마다 살짝 튐
        this.setPose(himg, 'run');
        this.afterimages(himg, crew, 230, color, speed);
        this.tw({ targets: himg, y: by - 18, duration: ms(58), yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
        await this.tw({ targets: himg, x: bx + d * to, scaleX: sx0, scaleY: sy0, duration: ms(230), ease: 'Quad.easeIn' });
      }
      // 3 한 방: 휘두르는 그림으로 바꾸고 체중을 실어 살짝 앞으로
      this.setPose(himg, 'strike');
      to += 22;
      await pose({ x: to }, 60, 'Quad.easeOut');
    } else {
      // 2 순간 돌진 (동작 그림이 없을 때): 몸이 앞으로 늘어나며 사라지고 → 지나간 길에 잔상 띠 → 상대 앞에 확 나타남.
      //   지팡이는 상대 머리 위에 나타나 잠깐 멈췄다 내리꽂고, 원반은 상대를 지나친 자리에 나타남
      const air = style === 'smash' ? -250 : 0;
      await this.blink(mover, crew, bx + d * to, by + air, d, color, speed, { sx: sx0, sy: sy0, lean: style === 'smash' ? -26 : style === 'rush' ? -10 : 10 });
      if (style === 'smash') {
        await this.wait(ms(110));
        await pose({ y: 0, sy: 1.14, sx: 0.92, angle: 30 }, 110, 'Quad.easeIn');
        this.dust(tx - d * 56, this.at.floorY + 14, -d, speed);
        this.tw({ targets: mover, scaleX: sx0 * 1.1, scaleY: sy0 * 0.88, duration: ms(70), yoyo: true });
      } else if (style === 'rush') {
        await this.wait(ms(160));
      } else {
        await pose({ x: to + 18, angle: 28 }, 70, 'Quad.easeIn');
      }
    }
    switch (style) {
      case 'sword':
        if (!fx.sprite(FX.slash, tx, hy - 10, { width: 540 * k, angle: 180 - d * 14, flipX: !flip, hold: 160 }, speed)) this.crescent(tx, hy, 142, -125, 35, d, 0xffe9a8, speed);
        break;
      case 'smash':
        if (!fx.sprite(FX.shockwave, tx, this.at.floorY + 4, { width: 560 * k, hold: 260 }, speed)) this.ring(tx, this.at.floorY + 8, 0x9be37a, 2.4 * k, speed);
        sfx.clack(this.scene, 1.3);
        if (!calm()) this.scene.cameras.main.shake(ms(finish ? 220 : 140), finish ? 0.009 : 0.005);
        break;
      case 'rush':
        if (!fx.sprite(FX.cross, tx, hy, { width: 500 * k, flipX: flip, hold: 200 }, speed)) this.streak(tx - d * 150, hy, tx + d * 150, hy, 0xffe08a, speed);
        break;
      case 'claw':
        if (!fx.sprite(FX.claw, tx, hy, { width: 450 * k, flipX: flip, hold: 200 }, speed)) {
          for (let i = 0; i < 3; i++) this.streak(tx + d * (-104 + i * 48), hy - 112 + i * 11, tx + d * (-11 + i * 48), hy + 94 + i * 11, 0xff6a3d, speed);
        }
        break;
      default:
        if (!fx.sprite(FX.thrust, tx - d * 36, hy, { width: 520 * k, flipX: flip, wipe: true, hold: 140 }, speed)) this.streak(tx - d * 168, hy + 10, tx + d * 130, hy - 8, 0xffffff, speed);
    }
    contact(style === 'smash' ? 1.6 : style === 'claw' ? 1.3 : 1.2);
    // 4 그 자세로 잠깐 멈춤 (만화 한 컷). 맞부딪침이면 서로 튕겨 나감
    if (finish) await this.wait(ms(300));
    else await pose({ x: to - (style === 'rush' && !posed ? -36 : 66), angle: posed ? 0 : -8 }, 140);
    // 5 제자리로: 동작 그림이 있으면 돌아서 달려 돌아감, 없으면 순간이동
    if (posed && himg) await this.runBack(himg, bx, by, speed);
    else await this.blink(mover, crew, bx, by, -d, color, speed, { sx: sx0, sy: sy0, lean: 0 });
  }

  /** 동작 그림 id (말 그림에 기록한 체스맨 id 기준) */
  private canPose(o: unknown, name: 'run' | 'strike' | 'jump'): boolean {
    const id = o instanceof GameObjects.Image ? (o.getData('chessman') as string | undefined) : undefined;
    const key = `chessman-pose-${id}-${name}`;
    // 또렷한 말 그림이 아직이면 동작 그림과 크기가 달라 서 있는 채로 싸움
    return !!id && this.scene.textures.exists(key) && this.scene.textures.getFrame(key).height === (o as GameObjects.Image).height;
  }

  /** 말 그림을 동작 그림으로 바꿈 (null = 서 있는 말 그림). 동작 그림은 말 그림과 높이가 같아 크기·발 위치가 그대로 */
  private setPose(o: unknown, name: 'run' | 'strike' | 'jump' | null): void {
    if (!(o instanceof GameObjects.Image)) return;
    const id = o.getData('chessman') as string | undefined;
    if (!id) return;
    if (!name) return void o.setTexture(o.getData('still') as string);
    if (this.canPose(o, name)) o.setTexture(`chessman-pose-${id}-${name}`);
  }

  /** 돌아서서 달려 제자리로 돌아간 뒤 다시 상대를 보고 섬 */
  private async runBack(o: GameObjects.Image, x: number, y: number, speed: number): Promise<void> {
    const ms = (n: number) => n / speed;
    o.setFlipX(!o.flipX).setAngle(0);
    this.setPose(o, 'run');
    this.tw({ targets: o, y: y - 16, duration: ms(70), yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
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
    await this.tw({ targets: o, x: x0 + d * 48, scaleX: f.sx * 1.5, scaleY: f.sy * 0.82, alpha: 0, duration: ms(70), ease: 'Quad.easeIn' });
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
    const oy = this.at.chestY + (y - y0) * 0.5;
    const line = this.scene.add.graphics();
    for (let k = 0; k < 4; k++) line.lineStyle(k % 2 ? 4 : 8, 0xffffff, 0.75).lineBetween(ox + x0 + d * 38, oy - 88 + k * 58, ox + x - d * 56, oy - 88 + k * 58 + (k % 2 ? 11 : -8));
    this.root.add(line);
    this.scene.tweens.add({ targets: line, alpha: 0, duration: ms(200), onComplete: () => line.destroy() });
    o.setPosition(x - d * 56, y);
    if (o instanceof GameObjects.Image) o.setAngle(d * f.lean);
    vis.setAlpha(1);
    o.setScale(f.sx * 1.4, f.sy * 0.85);
    await this.tw({ targets: o, x, scaleX: f.sx, scaleY: f.sy, duration: ms(110), ease: 'Back.easeOut' });
  }

  /** 맞부딪침: 상대가 막아 불꽃이 튀고 둘 다 조금 밀림 (점수가 나오기 전이라 맞은 것처럼 보이지 않게) */
  private clash(t: 0 | 1, speed: number): void {
    const out = t === 0 ? -1 : 1;
    const x = (t === 0 ? -1 : 1) * SIDE_X - out * 86;
    const hy = this.at.chestY;
    sfx.hit(this.scene, HIT_KINDS[this.styles[1 - t]], 0.9, true);
    if (!this.fx.sprite(FX.sparks, x, hy, { width: 330, angle: out * 25, hold: 90 }, speed)) this.spark(x, hy, 0xffffff, speed);
    const shield = this.scene.add.ellipse(x + out * 14, hy, 76, 270, 0x9fd8ff, 0.4).setStrokeStyle(9, 0xe6f6ff, 0.95).setScale(0.5);
    this.root.add(shield);
    this.scene.tweens.add({ targets: shield, scaleX: 1.1, scaleY: 1.1, alpha: 0, duration: 300 / speed, ease: 'Quad.easeOut', onComplete: () => shield.destroy() });
    this.fx.hitStop(60, speed);
    this.fx.punch(0.6, speed);
    const crew = this.crews?.[t];
    if (crew) this.scene.tweens.add({ targets: crew, x: out * 20, duration: 70 / speed, yoyo: true, onComplete: () => crew.setX(0) });
    const hero = this.heroes[t];
    if (hero) this.scene.tweens.add({ targets: hero, angle: out * 6, duration: 80 / speed, yoyo: true, onComplete: () => hero.setAngle(0) });
  }

  /**
   * 맞는 순간 묶음 (만화 게임풍): 폭발 그림·불꽃 + 맞은 쪽 반동 + 임팩트 프레임(흰 번쩍임·집중선) + 히트 스톱 + 화면 당김 + 효과음 글자
   */
  private smack(t: 0 | 1, power: number, speed: number, o: { word?: Word; impact?: boolean; sparks?: boolean; wordSize?: number }): void {
    const x = (t === 0 ? -1 : 1) * SIDE_X;
    const hy = this.at.chestY;
    const out = t === 0 ? -1 : 1;
    // 때린 쪽 캐릭터의 전용 타격 효과가 있으면 그것이 주인공 (일반 폭발 대신)
    const sig = this.signatureOf((1 - t) as 0 | 1);
    const own = !!sig && this.fx.sprite(sig.id, x, hy, { width: 370 + power * 75, angle: out * 6, hold: 200 }, speed);
    if (sig?.word) o = { ...o, word: sig.word };
    if (o.impact && !own) this.fx.sprite(FX.impact, x, hy + 18, { width: 290 + power * 85, angle: out * 8, hold: 150 }, speed);
    if (o.sparks) this.fx.sprite(FX.sparks, x + out * 18, hy, { width: 350, angle: out * 20, hold: 90 }, speed);
    this.fx.impactFrame(x, hy, power, speed);
    this.hit(t, power, speed);
    // 결정타: 맞은 대표 캐릭터가 뒤로 크게 젖혀지며 밀려남 (그대로 흰 빛에 싸여 사라짐)
    const victim = this.heroes[t];
    if (victim) this.scene.tweens.add({ targets: victim, x: victim.x + out * 60, y: victim.y - 16, angle: out * 24, delay: 60 / speed, duration: 160 / speed, ease: 'Quad.easeOut' });
    this.fx.hitStop(50 + power * 40, speed);
    this.fx.punch(power, speed);
    if (o.word) this.fx.word(o.word, x - out * 64, hy - 128, o.wordSize ?? 270 + power * 40, speed, out * -10);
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
    sfx.hit(this.scene, HIT_KINDS[this.styles[1 - t]], power);
    const imgs = crew.list.filter((o): o is GameObjects.Image => o instanceof GameObjects.Image);
    imgs.forEach((o) => o.setTintFill(0xffffff));
    this.scene.time.delayedCall(70 / speed, () => imgs.forEach((o) => crew.alpha > 0 && (o.getData('tint') ? o.setTint(o.getData('tint') as number) : o.clearTint())));
    const out = t === 0 ? -1 : 1;
    this.scene.tweens.add({ targets: crew, x: out * 22 * power, duration: 55 / speed, yoyo: true, repeat: 1, onComplete: () => crew.setX(0) });
    const hero = this.heroes[t];
    if (hero) this.scene.tweens.add({ targets: hero, angle: out * 9 * power, duration: 70 / speed, yoyo: true, onComplete: () => hero.setAngle(0) });
  }

  /** 초승달 모양 베기 빛 (d = -1이면 좌우를 뒤집음). 각도는 도 단위 */
  private crescent(cx: number, cy: number, r: number, from: number, to: number, d: number, color: number, speed: number): void {
    const rad = (deg: number) => ((d > 0 ? deg : 180 - deg) * Math.PI) / 180;
    const ccw = d > 0 ? to < from : to > from;
    const g = this.scene.add.graphics({ x: cx, y: cy });
    for (const [w, c, a] of [
      [40, color, 0.25],
      [20, color, 0.7],
      [8, 0xffffff, 1],
    ] as const) {
      g.lineStyle(w, c, a).beginPath().arc(0, 0, r, rad(from), rad(to), ccw).strokePath();
    }
    this.root.add(g);
    this.scene.tweens.add({ targets: g, alpha: 0, scale: 1.18, duration: 300 / speed, delay: 50 / speed, onComplete: () => g.destroy() });
  }

  /** 곧은 빛 줄기 하나 */
  private streak(x0: number, y0: number, x1: number, y1: number, color: number, speed: number): void {
    const g = this.scene.add.graphics();
    g.lineStyle(28, color, 0.35).lineBetween(x0, y0, x1, y1);
    g.lineStyle(9, 0xffffff, 1).lineBetween(x0, y0, x1, y1);
    this.root.add(g);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 280 / speed, delay: 50 / speed, onComplete: () => g.destroy() });
  }

  /** 맞은 자리에서 사방으로 튀는 불꽃 */
  private spark(x: number, y: number, color: number, speed: number): void {
    const g = this.scene.add.graphics({ x, y });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.3;
      g.lineStyle(k % 2 ? 5 : 9, k % 2 ? color : 0xffffff, 1).lineBetween(Math.cos(a) * 26, Math.sin(a) * 26, Math.cos(a) * 74, Math.sin(a) * 74);
    }
    g.fillStyle(0xffffff, 0.9).fillCircle(0, 0, 22);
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
    const light = this.scene.add.ellipse(x, this.at.chestY + 10, 310, 390, 0xffffff, 0.85).setScale(0.5).setAlpha(0);
    this.root.add(light);
    this.scene.tweens.add({ targets: light, alpha: { from: 0.9, to: 0 }, scale: 1.35, duration: 700, ease: 'Quad.easeOut', onComplete: () => light.destroy() });
    this.scene.tweens.add({ targets: crew, alpha: 0, y: -60, duration: 560, delay: 160 });
  }

  private clearDice(): void {
    for (const d of [...this.dice, ...this.details]) d.destroy();
    this.dice = [];
    this.details = [];
  }

  /** 양쪽 주사위 크기는 같게: 많이 굴리는 쪽에 맞춤 */
  private get die(): number {
    const r = this.lastRoll;
    return dieSize(r ? Math.max(r.attacker.dice.length, r.defender.dice.length) : 0);
  }

  /** 첫 줄 주사위의 위쪽 끝 (이름표 바로 아래) */
  private get diceTop(): number {
    return this.at.diceY - 46;
  }

  /** 발판 아래에 주사위를 1로 놓음 (한 줄 3개) */
  private layDice(side: SideRoll, at: 0 | 1): DieView[] {
    const cx = at === 0 ? -SIDE_X : SIDE_X;
    const size = this.die;
    const out = side.dice.map((_, i) => {
      const row = Math.floor(i / PER_ROW);
      const inRow = Math.min(PER_ROW, side.dice.length - row * PER_ROW);
      const x = cx + ((i % PER_ROW) - (inRow - 1) / 2) * (size + 12);
      const d = new DieView(this.scene, x, this.diceTop + size / 2 + row * (size + 10), size, 6, this.fightersNow?.[at].dice);
      this.root.add(d);
      return d;
    });
    this.dice.push(...out);
    return out;
  }

  /** 주사위 아래 한 줄: 주사위 합 · 지력 · 속성 */
  private drawDetails(r: BattleRoll): void {
    let low = 0;
    [r.attacker, r.defender].forEach((side, i) => {
      const parts = [`주사위 ${side.dice.filter((_, k) => !side.removed.includes(k)).reduce((a, b) => a + b, 0)}`];
      if (side.intellect) parts.push(`지력 ${side.intellect}`);
      if (side.attribute) parts.push(`속성 ${side.attribute > 0 ? '+' : ''}${side.attribute}`);
      if (side.flat) parts.push(`+${side.flat}`);
      if (side.fixed !== null) parts.splice(0, parts.length, `고정 ${side.fixed}`);
      const rows = Math.ceil(side.dice.length / PER_ROW);
      const top = this.diceTop + rows * (this.die + 10) - 2;
      const detail = fitText(text(this.scene, i === 0 ? -SIDE_X : SIDE_X, top, parts.join(' · '), 20, '#f3e9d2', { fontStyle: 'bold', backgroundColor: '#1c120acc', padding: { x: 10, y: 4 } }).setOrigin(0.5, 0), 340, 15);
      this.root.add(detail);
      low = Math.max(low, top + detail.height);
      this.details.push(detail);
    });
    // 결과 글과 카드 글은 그 아래 가운데
    this.result.setY(low + 22);
    this.message.setY(low + 22);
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
    // 같은 자리라 앞의 알림(지원 효과 등)은 치움
    this.say('');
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
      const t = waxSeal(this.scene, (i === 0 ? -1 : 1) * SCORE_X, this.at.scoreY + 100, win ? 136 : 112, color, w, w.length > 2 ? 26 : win ? 42 : 34)
        .setScale(2.2)
        .setAlpha(0)
        .setAngle(i === 0 ? -8 : 8);
      this.root.add(t);
      this.stamps.push(t);
      this.scene.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 220, delay: i * 90, ease: 'Back.easeOut' });
    });
    await strike;
    vanishLosers();
    if (winner >= 0) this.cheer(winner as 0 | 1);
    await this.wait(300);
  }

  /** 이긴 쪽: 두 번 뛰어오르고 발밑이 환해짐 */
  private cheer(i: 0 | 1): void {
    const crew = this.crews?.[i];
    if (!crew) return;
    const x = (i === 0 ? -1 : 1) * SIDE_X;
    const light = glow(this.scene, x, this.at.chestY, 460, 560, 0xffd98a, 0.7);
    this.root.addAt(light, 0);
    this.scene.tweens.add({ targets: light, alpha: 0.25, duration: 900 });
    if (!calm()) this.scene.tweens.add({ targets: crew, y: -34, duration: 150, yoyo: true, repeat: 1, ease: 'Quad.easeOut', onComplete: () => crew.setY(0) });
  }

  close(): void {
    this.open = false;
    this.setBoost(false);
    this.boostTag = null;
    this.onClose?.();
    this.scene.tweens.add({
      targets: this.layer,
      alpha: 0,
      duration: 220,
      onComplete: () => {
        this.layer.setVisible(false);
        this.root.removeAll(true);
        this.back.removeAll(true);
      },
    });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((r) => this.scene.time.delayedCall(ms, r));
  }
}
