import { GameObjects, type Scene } from 'phaser';
import { DICE_SKINS, type DiceSkin } from '../../rules';
import { calm } from '../calm';
import { CORNERS, cubeFaces, DOT, ROUND, spin, unitVec, type Vec } from '../cube';
import { sfx } from '../sfx';
import { mix, text } from '../theme';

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
 * 멈춰 있을 때는 정면 한 면, 굴러갈 때는 세 면까지 비스듬히 보이며 튀어 오르다 멈춤 (docs/reference-analysis.md 2-1절).
 * 모양은 코드로 그린 도형 (그림 파일도 3D 모델도 없음). 내 주사위는 고른 빛깔로 (src/rules/data/dice-skins.ts).
 */
export class DieView extends GameObjects.Container {
  private g: GameObjects.Graphics;
  private num: GameObjects.Text | null = null;
  /** 구르는 동안 땅에 남는 그림자 */
  private shadow: GameObjects.Ellipse | null = null;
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

  /**
   * 구르는 정육면체 [2026-12-31 다시 그림]: 여섯 면의 눈이 실제 주사위처럼 이어져 돌아가고(마주 보는 면의 합은 7), 보이는 세 면까지 그림.
   * 3D 모델이 아니라 면마다 네모와 눈을 기울여 그린 그림. turn = 앞으로 남은 회전 (0이면 value가 정면)
   */
  private drawCube(value: number, turn: number, axis: Vec): void {
    const g = this.g.clear();
    const h = this.size / 2;
    const skin = this.skin;
    const faces = cubeFaces(value).map((f) => ({ v: f.v, n: spin(f.n, axis, turn), r: spin(f.r, axis, turn), d: spin(f.d, axis, turn) })).filter((f) => f.n[2] > 0.02).sort((p, q) => p.n[2] - q.n[2]);
    const at = (f: (typeof faces)[number], u: number, v: number) => ({ x: (f.n[0] + f.r[0] * u + f.d[0] * v) * h, y: (f.n[1] + f.r[1] * u + f.d[1] * v) * h });
    // 바탕: 모서리 색으로 면을 조금 크게 깔아 둥근 모서리 사이가 비지 않게
    for (const f of faces) g.fillStyle(skin.edge, 1).fillPoints(CORNERS.map(([u, v]) => at(f, u * 1.05, v * 1.05)), true);
    for (const f of faces) {
      // 빛은 왼쪽 위 앞에서: 면이 향한 쪽에 따라 밝기가 다름
      const light = Math.max(0, Math.min(1, 0.42 + f.n[2] * 0.42 - f.n[1] * 0.3 - f.n[0] * 0.14));
      const color = light > 0.72 ? mix(skin.body, 0xffffff, (light - 0.72) * 0.8) : mix(skin.shade, skin.body, light / 0.72);
      g.fillStyle(color, 1).fillPoints(ROUND.map(([u, v]) => at(f, u * 0.97, v * 0.97)), true);
      if (f.v > 6 || f.v < 1) continue;
      for (const [px, py] of PIPS6[f.v]) {
        const r = f.v === 1 ? 0.32 : 0.19;
        g.fillStyle(f.v === 1 ? skin.one : skin.ink, 1).fillPoints(DOT.map(([u, v]) => at(f, px * 0.54 + u * r, py * 0.54 + v * r)), true);
      }
    }
  }

  /**
   * 던져져 튀며 굴러 value로 멈춤. ms = 굴러가는 시간 (속도 반영해서 넘김).
   * 크게 한 번, 작게 두 번 튀고, 회전이 잦아들며 value가 정면으로 오고, 내려앉는 순간 납작해졌다 돌아옴 + 땅에 퍼지는 고리 + 딱 소리.
   * sound = false면 굴러가는 달그락 소리를 내지 않음 (여러 개를 함께 굴릴 때 하나만 소리 내게). 멈출 때 딱 소리는 항상.
   * pitch = 멈출 때 소리 높이 (0, 1, 2 …로 넘기면 한 개씩 멈출 때마다 높아짐). drift = 구르며 오는 거리
   */
  tumble(value: number, ms: number, hop = this.size * 0.9, sound = true, o: { pitch?: number; drift?: { x: number; y: number } } = {}): Promise<void> {
    const [baseX, baseY] = [this.x, this.y];
    const from = o.drift ?? { x: 0, y: 0 };
    const side = Math.random() < 0.5 ? -1 : 1;
    // 비스듬한 축으로 돌아야 세 면이 고루 보임
    const axis = unitVec([0.85 + Math.random() * 0.3, side * (0.5 + Math.random() * 0.35), side * 0.18]);
    const total = Math.PI * 2 * Math.max(1.5, ms / 330) + Math.random() * 0.6;
    const turns = Math.max(6, Math.round(ms / 110));
    let seg = -1;
    let fa = rand(this.sides);
    let fb = rand(this.sides);
    let bounces = 0;
    this.setAlpha(1);
    this.num?.destroy();
    this.num = null;
    this.shadow ??= this.scene.add.ellipse(0, 0, this.size, this.size * 0.4, 0x000000, 0.32);
    this.addAt(this.shadow, 0);
    if (sound) sfx.rattle(this.scene, ms * 0.75);
    const show = (t: number) => {
      // 튀는 높이: 던져 올림(0~0.46) → 작게(0.46~0.76) → 아주 작게(0.76~0.94) → 멈춤
      const [k, amp] = t < 0.46 ? [t / 0.46, 1] : t < 0.76 ? [(t - 0.46) / 0.3, 0.38] : t < 0.94 ? [(t - 0.76) / 0.18, 0.12] : [0, 0];
      const up = 4 * k * (1 - k) * amp * hop;
      const left = Math.pow(1 - t, 1.7);
      this.setPosition(baseX - from.x * left, baseY - from.y * left - up);
      this.shadow?.setPosition(0, this.size * 0.5 + up).setScale(Math.max(0.35, 1 - (up / hop) * 0.45)).setAlpha(1 - (up / hop) * 0.6);
      const hit = t >= 0.94 ? 3 : t >= 0.76 ? 2 : t >= 0.46 ? 1 : 0;
      if (hit > bounces) {
        bounces = hit;
        if (hit < 3 && (sound || hit === 1)) sfx.clack(this.scene, hit === 1 ? 0.7 : 0.4);
      }
      if (this.sides === 4) {
        this.g.rotation = side * Math.PI * 2 * (1 - Math.pow(1 - t, 3));
        if (t >= 0.84) return void this.face(value);
        const n = Math.floor(t * turns);
        if (n !== seg) {
          seg = n;
          fa = fb;
          fb = rand(this.sides);
        }
        this.drawTetra(this.g.clear(), (t * turns) % 1, fa, fb, seg % 2 ? -1 : 1);
      } else this.drawCube(value, total * Math.pow(1 - Math.min(1, t / 0.94), 1.9), axis);
    };
    show(0);
    return new Promise((resolve) => {
      this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: ms,
        onUpdate: (tw) => this.active && show(tw.getValue() ?? 0),
        onComplete: () => {
          if (!this.active) return resolve();
          this.setPosition(baseX, baseY);
          this.g.rotation = 0;
          this.shadow?.destroy();
          this.shadow = null;
          this.face(value);
          sfx.dieStop(this.scene, o.pitch ?? 0);
          this.landRing();
          this.setScale(1.26, 0.74);
          this.scene.tweens.add({ targets: this, scaleX: 1, scaleY: 1, duration: 220, ease: 'Back.easeOut', easeParams: [3], onComplete: () => resolve() });
        },
      });
    });
  }

  /** 멈춘 자리에서 납작하게 퍼지는 고리와 흙먼지 */
  private landRing(): void {
    if (calm() || !this.parentContainer) return;
    const S = this.size;
    const ring = this.scene.add.ellipse(this.x, this.y + S * 0.48, S, S * 0.42).setStrokeStyle(Math.max(3, S * 0.07), 0xffffff, 0.85);
    this.parentContainer.addAt(ring, Math.max(0, this.parentContainer.getIndex(this)));
    this.scene.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 300, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
  }
}
