import type { GameObjects, Scene } from 'phaser';
import { assetId } from './assets';
import { calm } from './calm';
import { lateImage } from './chrome';
import { embers, glow } from './field/BattleBackdrop';
import { TOP_H, type ResultSpots } from './layout';
import { sharpest } from './sharpArt';
import { fitText, mix, text } from './theme';

/** 시상대에 서는 한 사람 */
export interface Winner {
  place: number;
  name: string;
  color: number;
  chessman: string | null;
  mine: boolean;
}

/** 이겼을 때 금빛, 졌을 때 은빛, 시간 초과는 붉은빛 */
export type ResultTone = 'win' | 'lose' | 'timeout';

const TONES: Record<ResultTone, { veil: number; ray: number; light: number; head: [string, string, string]; edge: string }> = {
  win: { veil: 0x1c0f08, ray: 0xffc75a, light: 0xffb640, head: ['#fff6c8', '#ffd25a', '#d9861c'], edge: '#3a1a08' },
  lose: { veil: 0x0c1020, ray: 0x7f9ad8, light: 0x5d7fd0, head: ['#ffffff', '#cfdcf5', '#8a9cc4'], edge: '#141a33' },
  timeout: { veil: 0x1a0a0a, ray: 0xc05a3c, light: 0xa04028, head: ['#ffe3d6', '#ff9a7a', '#c0492c'], edge: '#3a0e08' },
};

const CONFETTI = 'fx-confetti';

/** 가운데 1위가 가장 높고, 왼쪽 2위, 오른쪽 3위 */
const STEPS = [
  { x: 0, r: 132, pillar: 104, hero: 1 },
  { x: -226, r: 98, pillar: 62, hero: 0.68 },
  { x: 226, r: 98, pillar: 40, hero: 0.62 },
] as const;
const SQUASH = 0.36;
/** 싸움터 그림에서 땅이 시작되는 높이 */
const GROUND = 0.47;

/**
 * 결과 화면의 그림 부분 [제안 2026-12-31]: 화면 전체를 덮는 배경과 빛줄기, 크게 박히는 글, 시상대.
 * 좌표는 화면 그대로. 돌려주는 것은 아래에서 위 순서 (글과 단추는 부르는 쪽이 그 위에 얹음)
 */
export function resultStage(scene: Scene, at: ResultSpots, head: string, sub: string, tone: ResultTone, winners: Winner[], view?: string): GameObjects.GameObject[] {
  const { width: W, height: H } = scene.scale;
  const look = TONES[tone];
  const out: GameObjects.GameObject[] = [];
  const cx = W / 2;
  out.push(scene.add.rectangle(0, TOP_H, W, H - TOP_H, look.veil, 0.9).setOrigin(0).setInteractive());
  const mid = at.stage + (at.floor - at.stage) * 0.5;
  // 그 판의 싸움터 풍경 [제안 2026-12-31]: 땅이 시상대 높이에 오게. 이기면 환하게, 지면 저녁빛으로
  const land = view
    ? lateImage(scene, view, (img) => {
        const line = at.floor - 215;
        const k = Math.max(W / img.width, (line - TOP_H) / (img.height * GROUND));
        img.setOrigin(0.5, GROUND).setPosition(cx, line).setScale(k).setTint({ win: 0xf2e6d6, lose: 0x6c78a6, timeout: 0x5a5660 }[tone]);
        const top = img.height * GROUND - (line - TOP_H) / k;
        img.setCrop(0, top, img.width, img.height - top);
      })
    : null;
  if (land) out.push(land);

  // 뒤에서 퍼지는 빛줄기: 아주 천천히 돎
  if (tone !== 'timeout') {
    const rays = scene.add.graphics().setPosition(cx, mid).setBlendMode('ADD');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      rays.fillStyle(look.ray, i % 2 ? 0.07 : 0.13).fillTriangle(0, 0, Math.cos(a) * 900, Math.sin(a) * 900, Math.cos(a + 0.2) * 900, Math.sin(a + 0.2) * 900);
    }
    // 위 단추 줄까지 번지지 않게
    const room = scene.make.graphics({}, false).fillStyle(0xffffff, 1).fillRect(0, TOP_H, W, H - TOP_H);
    rays.setMask(room.createGeometryMask()).once('destroy', () => room.destroy());
    out.push(rays);
    if (!calm()) scene.tweens.add({ targets: rays, angle: 360, duration: 90000, repeat: -1 });
    // 빛줄기가 순위 줄과 단추까지 내려오지 않게 아래를 다시 덮음
    const cover = scene.add.graphics();
    cover.fillGradientStyle(look.veil, look.veil, look.veil, look.veil, 0, 0, 0.96, 0.96).fillRect(0, at.floor - 90, W, 120);
    cover.fillStyle(look.veil, 0.96).fillRect(0, at.floor + 30, W, H - at.floor - 30);
    const lid = scene.add.graphics();
    lid.fillGradientStyle(look.veil, look.veil, look.veil, look.veil, 0.85, 0.85, 0, 0).fillRect(0, TOP_H, W, 190);
    out.push(cover, lid);
  }
  out.push(glow(scene, cx, mid, 760, (at.floor - at.stage) * 1.5, look.light, 0.42));

  // 시상대: 2·3위부터 그리고 1위를 맨 앞에
  const room1 = at.floor - at.stage - STEPS[0].pillar + 34;
  const tall = Math.min(520, room1);
  // 작은 휴대폰에서는 위쪽 글을 가리지 않게 낮게 뜀
  const leap = Math.min(58, 26 + room1 - tall);
  // 둘만 서면 (두 명 판, 2:2 팀전) 둘이 함께 가운데에 오게 오른쪽으로 조금 옮김
  const shift = winners.length === 2 ? 96 : 0;
  [...winners.slice(0, STEPS.length).entries()].reverse().forEach(([i, w]) => out.push(pedestal(scene, w, STEPS[i], cx + shift, at.floor, tall, i, tone !== 'timeout', leap)));

  const title = fitText(scene.add.existing(text(scene, cx, at.head, head, 92, '#ffffff', { fontStyle: '900', stroke: look.edge, strokeThickness: 14 }).setOrigin(0.5)), W - 40);
  const g = title.context.createLinearGradient(0, 0, 0, title.height / 2);
  look.head.forEach((c, i) => g.addColorStop(i / 2, c));
  title.setFill(g).setShadow(0, 6, '#000000', 12, true, true);
  const line = fitText(text(scene, cx, at.sub, sub, 24, '#ffffff', { fontStyle: '700', stroke: look.edge, strokeThickness: 5 }).setOrigin(0.5), W - 60);
  out.push(title, line);
  const s = title.scale;
  title.setScale(s * (tone === 'win' ? 2.1 : 1.25)).setAlpha(0);
  scene.tweens.add({
    targets: title,
    scale: s,
    alpha: 1,
    delay: 180,
    duration: tone === 'win' ? 230 : 380,
    ease: tone === 'win' ? 'Cubic.easeIn' : 'Cubic.easeOut',
    onComplete: () => {
      if (tone !== 'win') return;
      if (!calm()) scene.cameras.main.shake(200, 0.008);
    },
  });
  if (tone === 'win' && !calm()) out.push(confetti(scene, W, winners.map((w) => w.color)), embers(scene, 0, W, at.floor - 160, at.floor + 40));
  return out;
}

/** 육각 기둥 하나와 그 위에 선 사람. cheer면 1위가 뛰어오르고, 아무도 도착하지 못했으면 그냥 서 있음 */
function pedestal(scene: Scene, w: Winner, step: (typeof STEPS)[number], cx: number, floor: number, tall: number, order: number, cheer: boolean, leap: number): GameObjects.Container {
  const { r, pillar } = step;
  const c = scene.add.container(cx + step.x, floor);
  const g = scene.add.graphics();
  const hex = (dy: number, k = 1) => [0, 60, 120, 180, 240, 300].map((d) => ({ x: r * k * Math.cos((d * Math.PI) / 180), y: dy + r * k * SQUASH * Math.sin((d * Math.PI) / 180) }));
  const [top, low] = [hex(-pillar), hex(0)];
  g.fillStyle(0x000000, 0.45).fillEllipse(0, 14, r * 2.3, r * 0.9);
  [0x5a5044, 0x8a7d68, 0x5a5044].forEach((base, k) => g.fillStyle(mix(base, w.color, 0.42), 1).fillPoints([top[k], top[k + 1], low[k + 1], low[k]], true));
  g.lineStyle(3, 0x1c120a, 1);
  [0, 1, 2].forEach((k) => g.strokePoints([top[k], top[k + 1], low[k + 1], low[k]], true, true));
  g.fillStyle(0xe8dcc0, 1).fillPoints(top, true).strokePoints(top, true, true);
  g.fillStyle(mix(w.color, 0xffffff, 0.12), 1).fillPoints(hex(-pillar, 0.8), true);
  c.add(g);
  const face = -pillar / 2 + r * SQUASH * 0.87 - (order === 0 ? 12 : 4);
  const medal = ['#ffe08a', '#e6edf7', '#f0b98a'][w.place - 1] ?? '#f3e2c0';
  c.add(text(scene, 0, face, `${w.place}위`, Math.min(44, pillar * 0.52), medal, { fontStyle: '900', stroke: '#1c120a', strokeThickness: 7 }).setOrigin(0.5));

  const id = w.chessman;
  const still = sharpest(scene, assetId.piece(id ?? ''));
  const jump = `chessman-pose-${id}-jump`;
  if (id && scene.textures.exists(still)) {
    const img = scene.add.image(0, -pillar + 8, still);
    let size = 1;
    /** 그림 갈아입기: 보이는 키는 같게. 뛰는 그림은 발이 이미 떠 있음 */
    const wear = (key: string): void => {
      img.setTexture(key).setOrigin(0.5, key === jump ? 1 : 0.94);
      size = (tall * step.hero) / img.height;
      img.setScale(size);
    };
    const happy = order === 0 && cheer;
    wear(happy && scene.textures.exists(jump) ? jump : still);
    if (!happy) img.setTint(0xc9c2d6);
    c.add(img);
    const y = img.y;
    /** 내려앉음: 바로 서면서 살짝 눌렸다 펴짐. 이긴 사람은 잠깐 섰다가 다시 뜀 */
    const land = (): void => {
      if (!img.active) return;
      wear(scene.textures.exists(still) ? still : assetId.piece(id));
      scene.tweens.add({ targets: img, scaleX: size * 1.06, scaleY: size * 0.93, duration: 80, yoyo: true });
      if (happy && !calm()) scene.time.delayedCall(HOP_REST, hop);
    };
    const hop = (): void => {
      if (!img.active) return;
      // 웅크렸다가 뛰어오르고, 가장 높은 곳에서 잠깐 머묾
      scene.tweens.add({
        targets: img,
        scaleX: size * 1.05,
        scaleY: size * 0.9,
        duration: 130,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!img.active) return;
          wear(scene.textures.exists(jump) ? jump : img.texture.key);
          scene.tweens.add({ targets: img, y: y - leap, duration: 300, ease: 'Cubic.easeOut', yoyo: true, hold: 110, onComplete: land });
        },
      });
    };
    img.setY(y - 60).setAlpha(0);
    scene.tweens.add({ targets: img, y, alpha: 1, delay: 260 + (2 - order) * 130, duration: 260, ease: 'Quad.easeIn', onComplete: land });
  }
  const tag = text(scene, 0, r * SQUASH - 2, w.mine ? `${w.name} (나)` : w.name, order === 0 ? 24 : 20, '#ffffff', { fontStyle: '800', backgroundColor: `#${mix(w.color, 0x000000, 0.45).toString(16).padStart(6, '0')}`, padding: { x: 12, y: 5 } }).setOrigin(0.5, 0.5);
  c.add(fitText(tag, r * 2 + 20));
  return c;
}

/** 이긴 사람이 내려앉아 서 있다가 다시 뛸 때까지 */
const HOP_REST = 1250;

/** 이긴 사람들 색의 색종이: 한 번 터지고 그침 */
function confetti(scene: Scene, w: number, colors: number[]): GameObjects.Particles.ParticleEmitter {
  if (!scene.textures.exists(CONFETTI)) scene.make.graphics({}, false).fillStyle(0xffffff, 1).fillRect(0, 0, 9, 16).generateTexture(CONFETTI, 9, 16).destroy();
  return scene.add.particles(0, 0, CONFETTI, {
    x: { min: 0, max: w },
    y: TOP_H - 20,
    lifespan: { min: 3200, max: 5200 },
    speedY: { min: 120, max: 320 },
    speedX: { min: -70, max: 70 },
    gravityY: 60,
    rotate: { min: 0, max: 360 },
    scaleX: { min: 0.35, max: 1.1 },
    alpha: { start: 1, end: 0.2 },
    tint: [...colors, 0xffd257, 0xffffff],
    frequency: 22,
    quantity: 2,
    stopAfter: 170,
    delay: 380,
  });
}
