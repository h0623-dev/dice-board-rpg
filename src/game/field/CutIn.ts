import { GameObjects, Scene } from 'phaser';
import { calm } from '../calm';
import { sfx } from '../sfx';
import { text } from '../theme';

/**
 * 전투 컷인 (사용자 결정 2026-12-13, 시안 1 「컷인 필살기」 + 3인 팀은 띠를 세 칸으로):
 * 비스듬한 띠가 화면을 가로지르며 팀원들의 눈매가 지나감. 가운데 넓은 칸 = 주사위를 굴리는 팀원, 양옆 좁은 칸 = 나머지 팀원.
 * 평소엔 짧게(약 0.6초), 영웅이 싸우거나 큰 점수 차로 이길 때는 길게(약 1.5초, 이름 표시).
 * 얼굴은 체스맨 카드 일러스트에서 눈 둘레를 잘라 씀 (새 그림 없음).
 */

/** 카드 일러스트(576×768)에서 눈 사이 가운데 자리 (가로, 세로 비율). 없으면 [0.5, 0.2] */
const EYES: Record<string, [number, number]> = {
  astel: [0.47, 0.17],
  bael: [0.5, 0.17],
  bardos: [0.5, 0.15],
  'belfry-gargoyle': [0.45, 0.2],
  belk: [0.42, 0.15],
  dol: [0.46, 0.18],
  escar: [0.5, 0.18],
  giselle: [0.45, 0.2],
  graum: [0.52, 0.15],
  gren: [0.48, 0.14],
  haran: [0.42, 0.22],
  kay: [0.5, 0.2],
  luciel: [0.42, 0.25],
  mariel: [0.48, 0.2],
  mirel: [0.52, 0.18],
  nia: [0.42, 0.2],
  ophel: [0.42, 0.2],
  orsi: [0.35, 0.24],
  ragen: [0.45, 0.2],
  rokan: [0.47, 0.15],
  'scorched-hand': [0.5, 0.35],
  sel: [0.5, 0.15],
  serin: [0.5, 0.15],
  toan: [0.45, 0.17],
  'trainee-mage': [0.5, 0.2],
  'trainee-scout': [0.42, 0.2],
  'trainee-shield': [0.47, 0.17],
  'trainee-spear': [0.5, 0.2],
  ur: [0.5, 0.17],
  vivian: [0.44, 0.25],
};

export interface CutInFace {
  /** 그림 키 (체스맨 카드, 없으면 말 그림이나 수문장 그림) */
  texture: string;
  /** 눈 자리 찾기용 체스맨 id (수문장이면 null) */
  chessman: string | null;
  /** 긴 컷인에 쓰는 이름 */
  name: string;
}

export interface CutInOptions {
  /** 가운데(주사위 굴리는 팀원)가 첫째, 나머지가 뒤 */
  faces: CutInFace[];
  color: number;
  /** 0 = 왼쪽(공격) 쪽에서 들어옴, 1 = 오른쪽(방어) */
  side: 0 | 1;
  long: boolean;
  /** 띠가 지나갈 화면 너비 (무대 단위) */
  width: number;
  y: number;
  speed: number;
}

const dark = (c: number, t: number) => {
  const r = ((c >> 16) & 255) * t;
  const g = ((c >> 8) & 255) * t;
  const b = (c & 255) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
};

export function playCutIn(scene: Scene, parent: GameObjects.Container, o: CutInOptions): Promise<void> {
  const faces = o.faces.filter((f) => scene.textures.exists(f.texture));
  if (faces.length === 0) return Promise.resolve();
  const ms = (n: number) => n / o.speed;
  const dir = o.side === 0 ? 1 : -1;
  const W = o.width;
  const bh = o.long ? 236 : 156;
  const bw = W * 1.5;
  const band = scene.add.container(-dir * W * 1.4, o.y).setAngle(o.side === 0 ? -9 : 9);

  // 바탕: 진영 색을 어둡게 한 띠 + 위아래 금테
  const g = scene.add.graphics();
  g.fillStyle(dark(o.color, 0.35), 1).fillRect(-bw / 2, -bh / 2, bw, bh);
  g.fillStyle(dark(o.color, 0.7), 1).fillRect(-bw / 2, -bh / 2, bw, bh * 0.18);
  band.add(g);

  // 칸 나누기: 가운데가 넓음 (3명 25·50·25, 2명 60·40, 1명 100)
  const order = faces.length === 3 ? [faces[1], faces[0], faces[2]] : faces;
  const widths = faces.length === 3 ? [0.25, 0.5, 0.25] : faces.length === 2 ? [0.6, 0.4] : [1];
  const slotH = bh - 16;
  let x = -W / 2;
  const imgs: GameObjects.Image[] = [];
  const edges: number[] = [];
  order.forEach((f, k) => {
    const sw = W * widths[k];
    const img = scene.add.image(0, 0, f.texture).setOrigin(0);
    const tw = img.width;
    const th = img.height;
    const [ex, ey] = f.chessman ? (EYES[f.chessman] ?? [0.5, 0.2]) : [0.5, 0.4];
    // 눈 둘레가 칸을 채우게: 카드 높이의 약 1/4(긴 컷인은 조금 더 넓게)을 칸 높이에 맞춤
    let s = slotH / (th * (o.long ? 0.3 : 0.26));
    if (sw / s > tw) s = sw / tw;
    const cw = sw / s;
    const ch = slotH / s;
    const cx = Math.max(0, Math.min(tw - cw, ex * tw - cw / 2));
    const cy = Math.max(0, Math.min(th - ch, ey * th - ch * 0.42));
    img.setCrop(cx, cy, cw, ch).setScale(s).setPosition(x - cx * s, -slotH / 2 - cy * s);
    band.add(img);
    imgs.push(img);
    if (o.long) {
      const label = text(scene, x + sw / 2, slotH / 2 - 6, f.name, k === (faces.length === 3 ? 1 : 0) ? 22 : 17, '#ffffff', { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 5 }).setOrigin(0.5, 1);
      band.add(label);
    }
    x += sw;
    if (k < order.length - 1) edges.push(x);
  });

  // 칸 사이 비스듬한 흰 띠 (그림의 곧은 가장자리를 덮음)
  const sep = scene.add.graphics();
  for (const ex of edges) {
    const pts = [
      { x: ex - 3, y: -bh / 2 },
      { x: ex + 20, y: -bh / 2 },
      { x: ex + 3, y: bh / 2 },
      { x: ex - 20, y: bh / 2 },
    ];
    sep.fillStyle(0xffffff, 1).fillPoints(pts, true);
    sep.lineStyle(3, 0x1a0e06, 1).strokePoints(pts, true);
  }
  // 위아래 테두리
  sep.fillStyle(0xffd36b, 1).fillRect(-bw / 2, -bh / 2 - 5, bw, 7).fillRect(-bw / 2, bh / 2 - 2, bw, 7);
  sep.lineStyle(3, 0x1a0e06, 1).lineBetween(-bw / 2, -bh / 2 - 6, bw / 2, -bh / 2 - 6).lineBetween(-bw / 2, bh / 2 + 6, bw / 2, bh / 2 + 6);
  band.add(sep);

  // 띠 안을 스치는 바람 줄
  const lines = scene.add.graphics();
  for (let k = 0; k < 9; k++) {
    const ly = -bh / 2 + 12 + ((k * 37) % (bh - 24));
    const lx = -W / 2 + ((k * 151) % W);
    lines.lineStyle(k % 3 ? 2 : 4, 0xffffff, 0.7).lineBetween(lx, ly, lx + 90 + (k % 4) * 40, ly);
  }
  band.add(lines);
  // 움직임 줄이기: 흰 번쩍임 없이
  const flash = scene.add.rectangle(0, 0, bw, bh, 0xffffff, 1).setAlpha(0).setVisible(!calm());
  band.add(flash);

  const dim = scene.add.rectangle(0, 0, W * 3, W * 4, 0x000000, 0).setOrigin(0.5);
  parent.add([dim, band]);

  const hold = o.long ? 1050 : 380;
  sfx.whoosh(scene);
  scene.tweens.add({ targets: dim, fillAlpha: o.long ? 0.5 : 0.3, duration: ms(120) });
  scene.tweens.add({ targets: lines, x: -dir * 260, duration: ms(hold + 300) });
  // 그림은 들어오면서 살짝 밀려 움직임 (긴 컷인은 조금 당겨 보임)
  imgs.forEach((img) => scene.tweens.add({ targets: img, x: img.x - dir * 18, duration: ms(hold + 300) }));
  return new Promise((resolve) => {
    scene.tweens.add({
      targets: band,
      x: 0,
      duration: ms(150),
      ease: 'Cubic.easeOut',
      onComplete: () => {
        scene.tweens.add({ targets: flash, alpha: { from: 0.75, to: 0 }, duration: ms(220) });
        if (o.long) scene.time.delayedCall(ms(hold * 0.55), () => (sfx.whoosh(scene), scene.tweens.add({ targets: flash, alpha: { from: 0.5, to: 0 }, duration: ms(260) })));
        scene.tweens.add({
          targets: band,
          x: dir * W * 1.4,
          delay: ms(hold),
          duration: ms(160),
          ease: 'Cubic.easeIn',
          onComplete: () => {
            band.destroy();
            dim.destroy();
            resolve();
          },
        });
        scene.tweens.add({ targets: dim, fillAlpha: 0, delay: ms(hold), duration: ms(160) });
      },
    });
  });
}
