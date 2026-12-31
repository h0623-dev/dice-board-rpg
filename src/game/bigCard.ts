import { GameObjects, Scene } from 'phaser';
import { chessman, type ChessmanDef } from '../rules';
import { assetId } from './assets';
import { calm } from './calm';
import { costOf } from './chessmanInfo';
import { embers, glow } from './field/BattleBackdrop';
import { eyeSpot } from './faces';
import { coverImage } from './portrait';
import { sfx } from './sfx';
import { ATTR_COLORS, COLOR, fitText, mix, personalName, text } from './theme';

/**
 * 큰 카드 한 장 [제안 2026-12-31]: 그림이 카드를 가득 채우고, 테두리 색으로 등급을, 왼쪽 위 보석으로 속성을 알림.
 * 도감·불씨 보관소·이야기에서 함께 씀. 가운데가 기준점
 */
export const CARD_RATIO = 1.42;

const FRAME: Record<ChessmanDef['tier'], [number, number]> = {
  basic: [0x8c93a0, 0xd5dae2],
  normal: [0xa8642c, 0xf0bd7c],
  hero: [0xd89a1c, 0xfff0a8],
  monster: [0x6a35a8, 0xd3a4ff],
};

export interface CardOptions {
  /** 가지지 않은 카드는 어둡게 */
  dim?: boolean;
  /** 아래 능력치 줄 (작은 카드에서는 뺌) */
  stats?: boolean;
}

export function bigCard(scene: Scene, id: string, x: number, y: number, w: number, o: CardOptions = {}): GameObjects.Container {
  const def = chessman(id);
  const h = Math.round(w * CARD_RATIO);
  const k = w / 300;
  const [dark, light] = FRAME[def.tier];
  const [l, t] = [-w / 2, -h / 2];
  const r = 18 * k;
  const edge = Math.max(4, 9 * k);
  const out: GameObjects.GameObject[] = [];
  const base = scene.add.graphics();
  base.fillStyle(0x000000, 0.4).fillRoundedRect(l + 3 * k, t + 8 * k, w, h, r);
  base.fillStyle(mix(dark, 0x000000, 0.72), 1).fillRoundedRect(l, t, w, h, r);
  // 테두리: 위에서 아래로 어두워지는 띠를 겹쳐 금속처럼
  const tone = (p: number) => (o.dim ? mix(mix(light, dark, p), 0x1a1414, 0.45) : mix(light, dark, p));
  base.fillStyle(tone(0), 1).fillRoundedRect(l + 2, t + 2, w - 4, h - 4, r - 1);
  const [steps, span] = [16, h - r * 2 - 4];
  for (let i = 1; i < steps; i++) base.fillStyle(tone(i / steps), 1).fillRect(l + 2, t + 2 + r + (span * (i - 1)) / (steps - 1), w - 4, span / (steps - 1) + 1);
  base.fillStyle(tone(1), 1).fillRoundedRect(l + 2, t + h - 2 - r * 2, w - 4, r * 2, { tl: 0, tr: 0, bl: r - 1, br: r - 1 });
  base.fillStyle(ATTR_COLORS[def.attribute], 1).fillRect(l + edge, t + edge, w - edge * 2, h - edge * 2);
  out.push(base);
  const card = assetId.card(id);
  const [iw, ih] = [w - edge * 2, h - edge * 2];
  if (scene.textures.exists(card)) out.push(coverImage(scene, card, l + edge, t + edge, iw, ih, 0).setTint(o.dim ? 0x86818e : 0xffffff));
  // 아래 글 자리
  const shade = scene.add.graphics();
  const foot = o.stats === false ? 0.3 : 0.46;
  const ink = mix(ATTR_COLORS[def.attribute], 0x0c0608, 0.86);
  shade.fillGradientStyle(ink, ink, ink, ink, 0, 0, 0.97, 0.97).fillRect(l + edge, t + h * (1 - foot), iw, h * foot - edge);
  shade.lineStyle(Math.max(1.5, 2 * k), light, 0.9).strokeRect(l + edge, t + edge, iw, ih);
  out.push(shade);
  const name = personalName(def.name);
  const epithet = def.name === name ? '' : def.name.slice(0, -name.length).trim();
  // 작은 카드에서도 글자가 17보다 작아지지 않게 자리를 px로 잡음
  const [nameSize, epSize, labSize, valSize] = [Math.max(25, Math.round(33 * k)), Math.max(17, Math.round(17 * k)), Math.max(17, Math.round(15 * k)), Math.max(23, Math.round(27 * k))];
  const vy = h / 2 - edge - valSize * 0.62;
  const ly = vy - valSize * 0.5 - labSize * 0.52;
  const ny = o.stats === false ? h / 2 - edge - 24 * k : ly - labSize * 0.6 - nameSize * 0.58;
  if (epithet) out.push(fitText(text(scene, 0, ny - nameSize * 0.52 - epSize * 0.55, epithet, epSize, '#f0dfba', { fontStyle: 'bold', stroke: '#160a08', strokeThickness: 4 }).setOrigin(0.5), iw - 8 * k, 13));
  out.push(fitText(text(scene, 0, ny, name, nameSize, o.dim ? '#d5cec4' : '#ffffff', { fontStyle: '900', stroke: '#160a08', strokeThickness: Math.max(4, 6 * k) }).setOrigin(0.5), iw - 8 * k, 16));
  if (o.stats !== false) {
    const cell = iw / 4;
    ([['이동', def.move], ['공격', def.attack], ['방어', def.defense], ['지력', def.intellect]] as const).forEach(([label, v], i) => {
      const cx = l + edge + cell * (i + 0.5);
      out.push(text(scene, cx, ly, label, labSize, '#d8c49c', { fontStyle: 'bold' }).setOrigin(0.5));
      out.push(text(scene, cx, vy, `${v}`, valSize, v >= 4 ? '#ffd257' : '#ffffff', { fontStyle: '900', stroke: '#160a08', strokeThickness: 4 }).setOrigin(0.5));
    });
  }
  // 왼쪽 위 속성 보석 · 오른쪽 위 소환수치
  const gem = scene.add.graphics();
  const [gx, gy, gr] = [l + 30 * k, t + 30 * k, 23 * k];
  gem.fillStyle(mix(dark, 0x000000, 0.7), 1).fillCircle(gx, gy, gr + 3).fillStyle(light, 1).fillCircle(gx, gy, gr + 1);
  gem.fillStyle(mix(ATTR_COLORS[def.attribute], 0x000000, 0.35), 1).fillCircle(gx, gy, gr - 2).fillStyle(ATTR_COLORS[def.attribute], 1).fillCircle(gx, gy - gr * 0.14, gr * 0.78);
  out.push(gem);
  const icon = def.attribute === 'none' ? null : `tile-icon-attr-${def.attribute}`;
  if (icon && scene.textures.exists(icon)) out.push(scene.add.image(gx, gy, icon).setDisplaySize(gr * 1.75, gr * 1.75));
  const cost = text(scene, w / 2 - 14 * k, t + 28 * k, `${costOf(def)}`, Math.max(19, Math.round(21 * k)), '#fff3cf', { fontStyle: '900', stroke: '#160a08', strokeThickness: Math.max(3, 5 * k) }).setOrigin(1, 0.5);
  out.push(cost);
  return scene.add.container(x, y, out).setSize(w, h);
}

/** 카드 뒷면 (얻는 순간에 뒤집히기 전) */
function cardBack(scene: Scene, w: number): GameObjects.Container {
  const h = Math.round(w * CARD_RATIO);
  const g = scene.add.graphics();
  g.fillStyle(0x1a0d08, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 20).fillStyle(COLOR.brass, 1).fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 17);
  g.fillStyle(0x4a1d18, 1).fillRoundedRect(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 10);
  g.lineStyle(3, COLOR.goldN, 0.8).strokeRoundedRect(-w / 2 + 28, -h / 2 + 28, w - 56, h - 56, 8);
  // 가운데 등불 무늬
  g.fillStyle(COLOR.goldN, 1).fillTriangle(-34, -46, 34, -46, 0, -84).fillRect(-40, -46, 80, 9).fillRect(-40, 44, 80, 9);
  g.fillStyle(0xffe9a8, 1).fillEllipse(0, 4, 46, 72).fillStyle(0xf0903a, 1).fillEllipse(0, 14, 24, 42);
  g.lineStyle(5, COLOR.goldN, 1).lineBetween(-33, -38, -33, 46).lineBetween(33, -38, 33, 46);
  return scene.add.container(0, 0, [g]);
}

export interface CardGet {
  id: string;
  /** 위 큰 글 (「동료 합류!」) */
  title: string;
  /** 카드 아래 한 줄 */
  note: string;
}

/**
 * 카드 얻는 순간 [제안 2026-12-31]: 뒷면이 날아와 떨다가 뒤집히며 빛이 터지고 이름이 새겨짐. 한 번 누르면 바로 앞면, 또 누르면 닫힘.
 * 영웅은 빛줄기와 불티를 더함
 */
export function cardGet(scene: Scene, o: CardGet, done: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const def = chessman(o.id);
  const hero = def.tier === 'hero' || def.tier === 'monster';
  const color = hero ? FRAME[def.tier][0] : ATTR_COLORS[def.attribute];
  const w = Math.min(440, W * 0.62);
  const cy = H * 0.46;
  const shade = scene.add.rectangle(0, 0, W, H, 0x0a0508, 0.95).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade]).setDepth(960);
  const halo = glow(scene, W / 2, cy, W * 1.7, W * 1.9, color, 0);
  const rays = scene.add.graphics({ x: W / 2, y: cy }).setAlpha(0);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    rays.fillStyle(mix(color, 0xffffff, 0.55), i % 2 ? 0.1 : 0.17).fillTriangle(0, 0, Math.cos(a - 0.09) * H, Math.sin(a - 0.09) * H, Math.cos(a + 0.09) * H, Math.sin(a + 0.09) * H);
  }
  c.add([halo, rays]);
  if (hero && !calm()) c.add(embers(scene, 0, W, H * 0.4, H));
  const back = cardBack(scene, w).setPosition(W / 2, cy);
  const face = bigCard(scene, o.id, W / 2, cy, w).setVisible(false);
  const title = text(scene, W / 2, cy - (w * CARD_RATIO) / 2 - 74, o.title, 46, COLOR.gold, { fontStyle: '900', stroke: '#1a0a06', strokeThickness: 9 }).setOrigin(0.5).setAlpha(0);
  const note = fitText(text(scene, W / 2, cy + (w * CARD_RATIO) / 2 + 58, o.note, 24, COLOR.ink, { fontStyle: 'bold', stroke: '#1a0a06', strokeThickness: 5 }).setOrigin(0.5).setAlpha(0), W - 60);
  const more = text(scene, W / 2, H - 70, '누르면 계속', 20, COLOR.muted).setOrigin(0.5).setAlpha(0);
  c.add([back, face, title, note, more]);
  let open = false;
  let over = false;
  const show = (): void => {
    if (open) return;
    open = true;
    scene.tweens.killTweensOf(back);
    back.setVisible(false);
    face.setVisible(true).setScale(0.1, 1.08);
    sfx.reveal(scene, hero);
    if (!calm()) scene.cameras.main.flash(hero ? 260 : 160, 255, 244, 214);
    scene.tweens.add({ targets: face, scaleX: 1, scaleY: 1, duration: 340, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: halo, alpha: 0.75, duration: 260 });
    scene.tweens.add({ targets: rays, alpha: 1, duration: 420 });
    if (!calm()) scene.tweens.add({ targets: rays, angle: 360, duration: 46000, repeat: -1 });
    title.setScale(1.5);
    scene.tweens.add({ targets: title, alpha: 1, scale: 1, delay: 160, duration: 260, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: [note, more], alpha: 1, delay: 420, duration: 260 });
  };
  if (calm()) show();
  else {
    back.setPosition(W / 2, H + w).setAngle(-22).setScale(0.7);
    sfx.whoosh(scene);
    scene.tweens.add({
      targets: back,
      y: cy,
      angle: 0,
      scale: 1,
      duration: 460,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (open) return;
        sfx.rattle(scene, hero ? 620 : 300);
        scene.tweens.add({ targets: back, x: W / 2 + 7, duration: 40, yoyo: true, repeat: hero ? 7 : 3, onComplete: () => !open && scene.tweens.add({ targets: back, scaleX: 0.05, duration: 120, ease: 'Quad.easeIn', onComplete: show }) });
      },
    });
  }
  shade.on('pointerdown', () => {
    if (!open) return show();
    if (over || face.scaleX < 0.98) return;
    over = true;
    scene.tweens.killTweensOf([face, halo, rays, title, note, more]);
    c.destroy();
    done();
  });
  return c;
}

/** 얼굴이 상자 가운데에 오게 카드 그림을 놓을 자리 (이야기 장면·카드 상세). 그림이 상자 밖으로 비지 않게 막음 */
export function facePlace(id: string, scale: number, tex: { w: number; h: number }, box: { l: number; r: number; t: number; b: number }, eyeY: number): { x: number; y: number } {
  const [ex, ey] = eyeSpot(id);
  const [w, h] = [tex.w * scale, tex.h * scale];
  const hold = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
  return { x: hold((box.l + box.r) / 2 - ex * w, box.r - w, box.l), y: hold(eyeY - ey * h, box.b - h, box.t) };
}
