import { GameObjects, type Scene } from 'phaser';
import { DICE_SKINS, type DiceSkin } from '../../rules';
import { sfx } from '../sfx';
import { text } from '../theme';

/** 6면체 눈 위치 (-1~1) */
const PIPS6: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** 4면체(삼각형 면) 눈 위치 (크기 1 기준) */
const PIPS4: Record<number, [number, number][]> = {
  1: [[0, 0.1]],
  2: [[-0.2, 0.18], [0.2, 0.18]],
  3: [[0, -0.12], [-0.22, 0.24], [0.22, 0.24]],
  4: [[0, -0.18], [-0.25, 0.27], [0.25, 0.27], [0, 0.17]],
};

/** 빠진 주사위에 긋는 줄 */
const RED = 0xd62839;

const rand = (n: number) => 1 + Math.floor(Math.random() * n);

type Tri = [[number, number], [number, number], [number, number]];

/** 삼각형 from 안의 점을 삼각형 to의 같은 자리로 (무게중심 좌표) */
function mapTri(from: Tri, to: Tri, x: number, y: number): [number, number] {
  const [[ax, ay], [bx, by], [cx, cy]] = from;
  const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
  const b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
  const c = 1 - a - b;
  return [a * to[0][0] + b * to[1][0] + c * to[2][0], a * to[0][1] + b * to[1][1] + c * to[2][1]];
}

/**
 * 주사위 하나 (6면체 정육면체, 4면체 삼각뿔). 흰 바탕 검은 눈, 1은 크고 빨간 눈.
 * 멈춰 있을 때는 정면 한 면, 굴러갈 때는 두 면이 비스듬히 보이며 돌고 튀어 오르다 멈춤 (docs/reference-analysis.md 2-1절).
 * 모양은 코드로 그린 도형 (그림 파일 없음). 내 주사위는 고른 빛깔로 (src/rules/data/dice-skins.ts).
 */
export class DieView extends GameObjects.Container {
  private g: GameObjects.Graphics;
  private num: GameObjects.Text | null = null;
  value = 1;

  constructor(
    scene: Scene,
    x: number,
    y: number,
    readonly size: number,
    readonly sides: number = 6,
    /** 빛깔 (기본은 상아: 흰 바탕 검은 눈, 1은 빨간 눈) */
    readonly skin: DiceSkin = DICE_SKINS[0],
  ) {
    super(scene, x, y);
    this.g = scene.add.graphics();
    this.add(this.g);
    this.face(1);
  }

  /** 멈춘 모습. dim = 낙인으로 빠진 주사위 (흐리게 + 빨간 줄) */
  face(v: number, dim = false): this {
    this.value = v;
    const g = this.g.clear();
    const S = this.size;
    this.num?.destroy();
    this.num = null;
    if (this.sides === 4) this.drawTetra(g, 0, v, v);
    else {
      // 아래쪽 두께 + 그림자 → 정육면체가 놓인 느낌
      g.fillStyle(0x000000, 0.28).fillRoundedRect(-S / 2 + 3, -S / 2 + 6, S, S, S * 0.2);
      g.fillStyle(this.skin.shade, 1).fillRoundedRect(-S / 2, -S / 2 + S * 0.1, S, S, S * 0.2);
      g.fillStyle(this.skin.body, 1).fillRoundedRect(-S / 2, -S / 2, S, S, S * 0.2);
      g.lineStyle(2, this.skin.edge, 1).strokeRoundedRect(-S / 2, -S / 2, S, S, S * 0.2);
      if (this.skin.trim !== undefined) g.lineStyle(Math.max(1.5, S * 0.035), this.skin.trim, 0.9).strokeRoundedRect(-S * 0.42, -S * 0.42, S * 0.84, S * 0.84, S * 0.14);
      if (v >= 1 && v <= 6) this.pips6(g, 0, S, v, 1);
    }
    if (v > this.sides || v < 1) {
      this.num = text(this.scene, 0, this.sides === 4 ? S * 0.08 : 0, String(v), Math.round(S * 0.46), `#${this.skin.ink.toString(16).padStart(6, '0')}`, { fontStyle: 'bold' }).setOrigin(0.5);
      this.add(this.num);
    }
    // 빛깔 있는 주사위에서도 빨간 줄이 묻히지 않게 흰 줄을 밑에
    if (dim && this.skin.feat) g.lineStyle(7, 0xffffff, 1).lineBetween(-S / 2, S / 2, S / 2, -S / 2);
    if (dim) g.lineStyle(3, RED, 1).lineBetween(-S / 2, S / 2, S / 2, -S / 2);
    this.setAlpha(dim ? 0.35 : 1);
    return this;
  }

  /** 6면체 한 면의 눈 (cx = 면 가운데 x, w = 면 폭, sx = 가로 눌림) */
  private pips6(g: GameObjects.Graphics, cx: number, w: number, v: number, sx: number): void {
    const S = this.size;
    for (const [px, py] of PIPS6[v]) {
      const r = v === 1 ? S * 0.16 : S * 0.095;
      g.fillStyle(v === 1 ? this.skin.one : this.skin.ink, 1).fillEllipse(cx + px * w * 0.27, py * S * 0.27, r * 2 * sx, r * 2);
    }
  }

  /** 4면체: phase 0 = 정면 한 면, 0~1 = 꼭짓점이 옆으로(dir 쪽으로) 돌며 두 면이 보임 */
  private drawTetra(g: GameObjects.Graphics, phase: number, fa: number, fb: number, dir = 1): void {
    const S = this.size;
    const [l, r, top, bot] = [-S * 0.56, S * 0.56, -S * 0.52, S * 0.42];
    const ax = Math.sin(phase * Math.PI) * S * 0.4 * dir;
    g.fillStyle(0x000000, 0.28).fillTriangle(l + 3, bot + 6, r + 3, bot + 6, ax + 3, top + 6);
    g.fillStyle(this.skin.shade, 1).fillTriangle(l, bot + S * 0.1, r, bot + S * 0.1, ax, top + S * 0.1);
    if (phase === 0) {
      g.fillStyle(this.skin.body, 1).fillTriangle(l, bot, r, bot, 0, top);
      g.lineStyle(2, this.skin.edge, 1).strokeTriangle(l, bot, r, bot, 0, top);
      if (fa >= 1 && fa <= 4) for (const [px, py] of PIPS4[fa]) this.dot(g, px * S, py * S, fa === 1 ? S * 0.15 : S * 0.085, fa === 1 ? this.skin.one : this.skin.ink, 1);
      return;
    }
    // 앞 꼭짓점(ex)을 기준으로 왼쪽 면(밝음)·오른쪽 면(그늘)
    const ex = ax * 0.4;
    g.fillStyle(this.skin.body, 1).fillTriangle(l, bot, ex, bot, ax, top);
    g.fillStyle(this.skin.shade, 1).fillTriangle(ex, bot, r, bot, ax, top);
    g.lineStyle(2, this.skin.edge, 1).strokeTriangle(l, bot, r, bot, ax, top).lineBetween(ex, bot, ax, top);
    const full = r - l;
    const front: Tri = [[l, bot], [r, bot], [0, top]];
    const faces: [Tri, number][] = [
      [[[l, bot], [ex, bot], [ax, top]], fa],
      [[[ex, bot], [r, bot], [ax, top]], fb],
    ];
    for (const [tri, v] of faces) {
      const k = (tri[1][0] - tri[0][0]) / full;
      if (k < 0.25) continue;
      // 정면 삼각형 위 눈 자리를 기울어진 면으로 그대로 옮김 (무게중심 좌표)
      for (const [px, py] of PIPS4[v]) {
        const [x, y] = mapTri(front, tri, px * S, py * S);
        this.dot(g, x, y, v === 1 ? S * 0.12 : S * 0.075, v === 1 ? this.skin.one : this.skin.ink, k);
      }
    }
  }

  private dot(g: GameObjects.Graphics, x: number, y: number, r: number, color: number, sx: number): void {
    g.fillStyle(color, 1).fillEllipse(x, y, r * 2 * Math.min(1, sx + 0.3), r * 2);
  }

  /** 정육면체가 세로축으로 돌아 두 면(a 밝음, b 그늘)이 보이는 모습. phase 0~1 */
  private drawCube(phase: number, fa: number, fb: number): void {
    const g = this.g.clear();
    const S = this.size;
    const a = phase * (Math.PI / 2);
    const [wa, wb] = [S * Math.cos(a), S * Math.sin(a)];
    const x0 = -(wa + wb) / 2;
    const top = S * 0.16;
    g.fillStyle(0x000000, 0.25).fillRect(x0 + 4, -S / 2 + 8, wa + wb, S);
    // 윗면 띠 (밝은 회색)
    g.fillStyle(this.skin.top, 1).fillPoints(
      [
        { x: x0 + top * 0.6, y: -S / 2 - top },
        { x: x0 + wa + wb + top * 0.6, y: -S / 2 - top },
        { x: x0 + wa + wb, y: -S / 2 },
        { x: x0, y: -S / 2 },
      ],
      true,
    );
    g.fillStyle(this.skin.body, 1).fillRect(x0, -S / 2, wa, S);
    g.fillStyle(this.skin.shade, 1).fillRect(x0 + wa, -S / 2, wb, S);
    g.lineStyle(2, this.skin.edge, 1).strokeRect(x0, -S / 2, wa + wb, S).lineBetween(x0 + wa, -S / 2, x0 + wa, S / 2);
    if (wa > S * 0.18) this.pips6(g, x0 + wa / 2, wa, fa, wa / S);
    if (wb > S * 0.18) this.pips6(g, x0 + wa + wb / 2, wb, fb, wb / S);
  }

  /**
   * 그 자리에서 튀어 오르며 굴러 value로 멈춤. ms = 굴러가는 시간 (속도 반영해서 넘김).
   * 두 번 튀고, 한 바퀴 돌고, 면이 바뀌다가 마지막에 정면으로 멈추며 살짝 눌림 + 딱 소리.
   * sound = false면 굴러가는 달그락 소리를 내지 않음 (여러 개를 함께 굴릴 때 하나만 소리 내게). 멈출 때 딱 소리는 항상
   */
  tumble(value: number, ms: number, hop = this.size * 0.9, sound = true): Promise<void> {
    const baseY = this.y;
    const spin = Math.random() < 0.5 ? -1 : 1;
    const turns = Math.max(6, Math.round(ms / 110));
    let seg = -1;
    let fa = rand(this.sides);
    let fb = rand(this.sides);
    let landed = false;
    this.setAlpha(1);
    this.num?.destroy();
    this.num = null;
    if (sound) sfx.rattle(this.scene, ms * 0.75);
    return new Promise((resolve) => {
      this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: ms,
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          this.y = baseY - hop * Math.abs(Math.sin(Math.PI * 2 * t)) * (1 - t);
          this.rotation = spin * Math.PI * 2 * (1 - Math.pow(1 - t, 3));
          if (sound && !landed && t > 0.5) {
            landed = true;
            sfx.clack(this.scene, 0.6);
          }
          if (t < 0.84) {
            const k = Math.floor(t * turns);
            if (k !== seg) {
              seg = k;
              fa = fb;
              fb = rand(this.sides);
            }
            const phase = (t * turns) % 1;
            if (this.sides === 4) this.drawTetra(this.g.clear(), phase, fa, fb, seg % 2 ? -1 : 1);
            else this.drawCube(phase, fb, fa);
          } else this.face(value);
        },
        onComplete: () => {
          this.y = baseY;
          this.rotation = 0;
          this.face(value);
          sfx.clack(this.scene, 1);
          this.setScale(1.14, 0.84);
          this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 140, ease: 'Back.easeOut', onComplete: () => resolve() });
        },
      });
    });
  }
}
