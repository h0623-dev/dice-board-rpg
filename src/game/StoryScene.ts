import { GameObjects, Scene } from 'phaser';
import { CHAPTERS, STINGER, chessman, staging, type Staging, type StoryLine } from '../rules';
import { assetId } from './assets';
import { fetchBattleArt } from './battleArt';
import { lateImage } from './chrome';
import { onBack } from './backKey';
import { cardGet, facePlace, type CardGet } from './bigCard';
import { calm } from './calm';
import { embers } from './field/BattleBackdrop';
import { playCredits } from './credits';
import { eyeSpot } from './faces';
import { loadSave } from './save';
import { sfx } from './sfx';
import { sharpest, wantSharp } from './sharpArt';
import { ATTR_COLORS, COLOR, button, fitText, hex, mix, onPress, text } from './theme';

export interface StoryData {
  lines: readonly StoryLine[];
  /** 뒷배경으로 쓸 맵 */
  mapId: string;
  /** 첫머리 제목 카드 (없으면 바로 대사) */
  head?: { no: string; title: string };
  /** 대사가 끝난 뒤 얻는 카드들 */
  gets?: CardGet[];
  /** 마지막 이야기: 만든 사람들과 마지막 한마디 */
  ending?: boolean;
  next: { key: string; data?: object };
}

/** 한 글자에 걸리는 시간 */
const TYPE_MS = 26;
const SLANT = 56;
/** 아래 글 자리 높이 */
const TEXT_H = 380;

interface Side {
  id: string | null;
  img: GameObjects.Image | null;
  shape: GameObjects.Graphics;
  /** 0 = 듣는 중, 1 = 말하는 중 */
  lit: number;
  /** 들어올 때 옆에서 미끄러지는 거리 */
  slip: number;
  /** 큰 소리로 말할 때 잠깐 커짐 */
  pop: number;
}

/**
 * 이야기 장면 [제안 2026-12-31]: 두 사람이 비스듬히 갈라진 만화 칸 안에서 마주 보고, 말하는 쪽 칸이 넓고 밝아짐.
 * 새 그림 없이 카드 일러스트를 크게 써서 얼굴이 화면을 채움. 누르면 글이 다 나오고, 또 누르면 다음
 */
export class StoryScene extends Scene {
  private data0!: StoryData;
  private at = -1;
  private stages: Staging[] = [];
  private sides!: [Side, Side];
  private split = { d: 0 };
  private edge!: GameObjects.Graphics;
  private panelH = 0;
  /** 칸이 더 움직일 시간 (밀리초) */
  private moving = 0;
  private art: GameObjects.Image | null = null;
  private box!: GameObjects.Container;
  private words: GameObjects.Text | null = null;
  private full = '';
  private typing = false;
  private busy = false;
  private done = false;

  constructor() {
    super('story');
  }

  create(data: StoryData): void {
    this.data0 = data;
    this.at = -1;
    this.moving = 0;
    this.art = null;
    this.words = null;
    this.typing = this.busy = this.done = false;
    this.stages = staging(data.lines);
    const { width: W, height: H } = this.scale;
    this.panelH = H - TEXT_H;
    this.split.d = W / 2;
    this.backdrop();
    this.sides = [this.side(), this.side()];
    this.edge = this.add.graphics().setDepth(2);
    if (!calm()) embers(this, 0, W, H * 0.35, H * 0.8).setDepth(4);
    // 글 자리: 아래로 갈수록 짙은 어둠
    const veil = this.add.graphics().setDepth(5);
    veil.fillGradientStyle(0x0b0609, 0x0b0609, 0x0b0609, 0x0b0609, 0, 0, 1, 1).fillRect(0, this.panelH - 210, W, 210);
    veil.fillStyle(0x0b0609, 1).fillRect(0, this.panelH - 1, W, H - this.panelH + 1);
    this.box = this.add.container(0, 0).setDepth(20);
    const hit = this.add.rectangle(0, 0, W, H, 0x000000, 0).setOrigin(0).setDepth(10).setInteractive();
    onPress(hit, () => this.tap());
    button(this, W - 142, 14, '건너뛰기', () => this.finish(), { w: 130, h: 50, size: 18, align: 'center', color: COLOR.subtle }).setDepth(30);
    onBack(this, () => this.finish());
    this.cameras.main.fadeIn(320, 6, 3, 5);
    this.draw();
    if (data.head) this.titleCard(data.head);
    else this.step();
  }

  private backdrop(): void {
    const { width: W, height: H } = this.scale;
    this.add.rectangle(0, 0, W, H, 0x120a10).setOrigin(0);
    const place = (img: GameObjects.Image): void => {
      const s = Math.max(W / img.width, (this.panelH + 60) / img.height) * 1.04;
      img.setPosition(W / 2, this.panelH / 2).setScale(s).setTint(0xb8aec4);
      if (!calm()) this.tweens.add({ targets: img, scale: s * 1.08, duration: 14000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    };
    // 풍경 그림이 아직 안 왔으면 맵 그림을 먼저 깔아 둠
    const scene = assetId.battleScene(this.data0.mapId);
    if (!this.textures.exists(scene)) {
      const key = [assetId.map(this.data0.mapId), assetId.keyArt].find((k) => this.textures.exists(k));
      if (key) place(this.add.image(0, 0, key));
    }
    lateImage(this, scene, place);
    // 이 이야기에 나올 큰 그림을 미리 받음
    void fetchBattleArt(this, this.data0.lines.flatMap((l) => l[2] ?? []));
  }

  private side(): Side {
    const shape = this.make.graphics({}, false);
    this.events.once('shutdown', () => shape.destroy());
    return { id: null, img: null, shape, lit: 0, slip: 0, pop: 0 };
  }

  /** 칸이 움직이는 동안만 다시 그림 */
  update(_time: number, delta: number): void {
    if (this.moving <= 0) return;
    this.moving -= Math.min(delta, 50);
    this.draw();
  }

  /** 첫머리: 구간 번호와 제목이 잠깐 새겨졌다 사라짐 */
  private titleCard(head: { no: string; title: string }): void {
    const { width: W, height: H } = this.scale;
    const ch = CHAPTERS[this.data0.mapId];
    const cy = H * 0.4;
    const g = this.add.graphics();
    g.fillGradientStyle(0x0b0609, 0x0b0609, 0x0b0609, 0x0b0609, 0, 0, 0.9, 0.9).fillRect(0, cy - 190, W, 130);
    g.fillStyle(0x0b0609, 0.9).fillRect(0, cy - 60, W, 130).fillGradientStyle(0x0b0609, 0x0b0609, 0x0b0609, 0x0b0609, 0.9, 0.9, 0, 0).fillRect(0, cy + 70, W, 130);
    const no = text(this, W / 2, cy - 70, head.no, 26, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5);
    const name = fitText(text(this, W / 2, cy, head.title, 62, COLOR.gold, { fontStyle: '900', stroke: '#1a0a06', strokeThickness: 10 }).setOrigin(0.5), W - 60);
    const line = this.add.rectangle(W / 2, cy + 52, W * 0.6, 3, COLOR.brass);
    const sub = text(this, W / 2, cy + 86, ch ? (ch.no ? `제${ch.no}장 · ${ch.title}` : `외전 · ${ch.title}`) : '', 22, COLOR.ink).setOrigin(0.5);
    const c = this.add.container(0, 0, [g, no, name, line, sub]).setDepth(15).setAlpha(0);
    this.busy = true;
    sfx.drum(this);
    name.setScale(1.25);
    line.setScale(0, 1);
    this.tweens.add({ targets: c, alpha: 1, duration: 260 });
    this.tweens.add({ targets: name, scale: 1, duration: 420, ease: 'Back.easeOut' });
    this.tweens.add({ targets: line, scaleX: 1, delay: 160, duration: 420, ease: 'Cubic.easeOut' });
    this.time.delayedCall(1700, () => this.tweens.add({ targets: c, alpha: 0, duration: 260, onComplete: () => (c.destroy(), (this.busy = false), this.step()) }));
  }

  private tap(): void {
    if (this.busy || this.done) return;
    if (this.typing) {
      this.typing = false;
      this.words?.setText(this.full);
      return;
    }
    this.step();
  }

  private step(): void {
    this.moving = 640;
    this.at++;
    const line = this.data0.lines[this.at];
    if (!line) return this.finish();
    const [who, say, art] = line;
    const st = this.stages[this.at];
    this.showArt(art);
    const loud = /[!]/.test(say.slice(-2));
    ([st.left, st.right] as const).forEach((id, i) => this.seat(this.sides[i], id, i as 0 | 1));
    const { width: W } = this.scale;
    const alone = !st.left || !st.right;
    const d = alone ? (st.right ? -SLANT * 2 : st.left ? W + SLANT * 2 : W / 2) : st.active === null ? W / 2 : st.active === 0 ? W * 0.66 : W * 0.34;
    if (this.at === 0) this.split.d = d;
    else this.tweens.add({ targets: this.split, d, duration: 280, ease: 'Cubic.easeOut' });
    this.sides.forEach((s, i) => {
      this.tweens.add({ targets: s, lit: st.active === i ? 1 : 0, slip: 0, duration: 260, ease: 'Cubic.easeOut' });
      if (st.active === i && loud && !calm()) {
        s.pop = 0.07;
        this.tweens.add({ targets: s, pop: 0, duration: 420, ease: 'Cubic.easeOut' });
      }
    });
    this.speak(who, say.replace('{name}', loadSave().name || '이름 없는 소환사'));
  }

  /** 자리에 설 사람을 바꿈. 새 사람은 바깥쪽에서 미끄러져 들어옴 */
  private seat(s: Side, id: string | null, i: 0 | 1): void {
    if (s.id === id) return;
    s.img?.clearMask();
    s.img?.destroy();
    s.img = null;
    s.id = id;
    if (!id) return;
    const key = [assetId.card(id), assetId.piece(id)].find((k) => this.textures.exists(k));
    if (!key) return;
    const img = this.add.image(0, 0, sharpest(this, key)).setOrigin(0).setDepth(1).setMask(s.shape.createGeometryMask());
    s.img = img;
    // 크기는 draw가 그림 크기에 맞춰 다시 잡음
    wantSharp(this, key, (big) => img.active && img.setTexture(big));
    s.lit = 0;
    s.slip = i === 0 ? -160 : 160;
  }

  /** 갈라진 칸 두 개와 금빛 경계를 지금 값으로 다시 그림 */
  private draw(): void {
    const { width: W } = this.scale;
    const h = this.panelH;
    const d = this.split.d;
    this.edge.clear();
    this.sides.forEach((s, i) => {
      const poly = i === 0 ? [{ x: 0, y: 0 }, { x: d + SLANT, y: 0 }, { x: d - SLANT, y: h }, { x: 0, y: h }] : [{ x: d + SLANT, y: 0 }, { x: W, y: 0 }, { x: W, y: h }, { x: d - SLANT, y: h }];
      s.shape.clear().fillStyle(0xffffff).fillPoints(poly, true);
      if (!s.img || !s.id) return;
      const [l, r] = i === 0 ? [0, Math.min(W, d + SLANT)] : [Math.max(0, d - SLANT), W];
      if (r - l < 4) return void s.img.setVisible(false);
      const scale = Math.max((W * 1.16) / s.img.width, (h * 1.04) / s.img.height) * (1 + s.lit * 0.03 + s.pop);
      const p = facePlace(s.id, scale, { w: s.img.width, h: s.img.height }, { l, r, t: 0, b: h }, h * 0.36);
      s.img.setVisible(true).setScale(scale).setPosition(p.x + s.slip, p.y).setTint(mix(0x5c5468, 0xffffff, s.lit));
    });
    if (this.sides[0].img && this.sides[1].img) {
      this.edge.lineStyle(14, 0x0b0609, 1).lineBetween(d + SLANT, 0, d - SLANT, h);
      this.edge.lineStyle(5, COLOR.goldN, 1).lineBetween(d + SLANT, 0, d - SLANT, h);
    }
  }

  /** 화면 전체 그림 (결말). 없는 그림은 처음 화면 그림으로 */
  private showArt(id: string | undefined): void {
    const key = id ? [id, assetId.keyArt].find((k) => this.textures.exists(k)) : undefined;
    if (this.art && this.art.texture.key === key) return;
    const old = this.art;
    this.art = null;
    if (old) this.tweens.add({ targets: old, alpha: 0, duration: 400, onComplete: () => old.destroy() });
    if (!key) return;
    const { width: W } = this.scale;
    const img = this.add.image(W / 2, this.panelH / 2, key).setDepth(3).setAlpha(0);
    const s = Math.max(W / img.width, (this.panelH + 20) / img.height);
    img.setScale(s);
    this.art = img;
    sfx.horn(this, true);
    this.tweens.add({ targets: img, alpha: 1, duration: 900 });
    if (!calm()) this.tweens.add({ targets: img, scale: s * 1.08, duration: 12000, ease: 'Sine.easeOut' });
  }

  private speak(who: string | null, say: string): void {
    const { width: W, height: H } = this.scale;
    this.box.removeAll(true);
    const top = this.panelH - 26;
    if (who) {
      const def = chessman(who);
      const name = text(this, 0, 0, def.name, 25, '#ffffff', { fontStyle: '800', stroke: '#160a08', strokeThickness: 4 }).setOrigin(0, 0.5);
      const right = this.stages[this.at].active === 1;
      const w = name.width + 52;
      const x = right ? W - 28 - w : 28;
      const g = this.add.graphics();
      const c = ATTR_COLORS[def.attribute];
      g.fillStyle(0x160a08, 1).fillRoundedRect(x - 3, top - 27, w + 6, 54, 12).fillStyle(c, 1).fillRoundedRect(x, top - 24, w, 48, 10);
      g.fillStyle(mix(c, 0xffffff, 0.3), 1).fillRoundedRect(x + 3, top - 21, w - 6, 18, 8);
      name.setPosition(x + 26, top + 1);
      this.box.add([g, name]);
    }
    const t = text(this, W / 2, 0, '', 31, who ? COLOR.ink : hex(COLOR.goldN), { fontStyle: 'bold', lineSpacing: 14, align: who ? 'left' : 'center', wordWrap: { width: W - 88 } });
    this.full = t.getWrappedText(say).map((l) => l.trim()).join('\n');
    t.setWordWrapWidth(null).setText(this.full);
    const room = H - top - 40;
    t.setOrigin(who ? 0 : 0.5, 0).setPosition(who ? 44 : W / 2, top + 48 + Math.max(0, (room - 60 - t.height) * 0.3)).setText('');
    this.words = t;
    const more = text(this, W - 44, H - 40, '▼', 24, COLOR.gold).setOrigin(0.5).setAlpha(0);
    this.box.add([t, more]);
    this.typing = true;
    let n = 0;
    const tick = this.time.addEvent({
      delay: TYPE_MS,
      loop: true,
      callback: () => {
        if (this.words !== t) return tick.remove();
        n++;
        if (this.typing && n < this.full.length) {
          t.setText(this.full.slice(0, n));
          if (who && n % 4 === 1) sfx.talk(this, who);
          return;
        }
        this.typing = false;
        t.setText(this.full);
        tick.remove();
        more.setAlpha(1);
        if (!calm()) this.tweens.add({ targets: more, y: H - 32, duration: 420, yoyo: true, repeat: -1 });
      },
    });
  }

  /** 끝: (마지막 이야기면 만든 사람들) → 얻은 카드 → 다음 화면. 건너뛰어도 카드는 보여 줌 */
  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.typing = false;
    this.words = null;
    const go = () => {
      this.cameras.main.fadeOut(220, 6, 3, 5);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(this.data0.next.key, this.data0.next.data));
    };
    const gets = [...(this.data0.gets ?? [])];
    const cards = (): void => {
      const g = gets.shift();
      if (g) cardGet(this, g, cards);
      else go();
    };
    if (!this.data0.ending) return cards();
    playCredits(this, () => this.scene.restart({ ...this.data0, lines: STINGER, head: undefined, ending: false } satisfies StoryData));
  }
}

/** 시험용: 모든 이야기 인물의 얼굴 자리가 있는지 볼 때 씀 */
export const hasEyes = (id: string): boolean => eyeSpot(id).every((v) => v > 0 && v < 1);
