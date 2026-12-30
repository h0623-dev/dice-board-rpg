import { GameObjects, Scene } from 'phaser';

/**
 * 맵을 살아 있는 게임 판처럼 보이게 하는 효과 (그림이 아니라 코드로 만드는 빛·그림자 도형):
 * 흘러가는 구름 그림자, 떠오르는 빛가루, 화면 가장자리 어둡게, 관문 소용돌이.
 */

const DOT = 'fx-dot';
const CLOUD = 'fx-cloud';

/** 가운데가 진하고 바깥으로 흐려지는 동그라미 텍스처 */
export function softCircle(scene: Scene, key: string, size: number, inner: string, outer: string): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return;
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
}

export function ensureFxTextures(scene: Scene): void {
  softCircle(scene, DOT, 32, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  softCircle(scene, CLOUD, 256, 'rgba(0,0,0,1)', 'rgba(0,0,0,0)');
}

/** 맵 위를 천천히 흘러가는 구름 그림자 */
export class CloudShadows {
  private clouds: GameObjects.Image[] = [];

  constructor(
    scene: Scene,
    layer: GameObjects.Container,
    private width: number,
    height: number,
  ) {
    const n = Math.max(3, Math.round(width / 600));
    for (let i = 0; i < n; i++) {
      const img = scene.add.image((i / n) * (width + 800) - 400, height * (0.2 + 0.6 * ((i * 37) % 10) / 10), CLOUD);
      img.setDisplaySize(620 + (i % 3) * 140, 300 + (i % 2) * 90).setAlpha(0.14 + (i % 3) * 0.03);
      layer.add(img);
      this.clouds.push(img);
    }
  }

  update(delta: number): void {
    for (const c of this.clouds) {
      c.x += delta * 0.012;
      if (c.x - c.displayWidth / 2 > this.width) c.x = -c.displayWidth / 2;
    }
  }
}

/** 맵 전체에서 반짝이며 떠오르는 빛가루 */
export function lightMotes(scene: Scene, width: number, height: number): GameObjects.Particles.ParticleEmitter {
  return scene.add.particles(0, 0, DOT, {
    x: { min: 0, max: width },
    y: { min: 0, max: height },
    lifespan: { min: 2600, max: 5200 },
    speedX: { min: -7, max: 7 },
    speedY: { min: -20, max: -6 },
    scale: { start: 0.42, end: 0.05 },
    alpha: { start: 0.85, end: 0 },
    tint: [0xfff1a8, 0xd8fff4, 0xffe0f4, 0xffffff],
    blendMode: 'ADD',
    frequency: Math.max(40, Math.round(160000 / width)),
    quantity: 1,
  });
}

/** 판 영역 가장자리를 살짝 어둡게 (가운데로 눈이 가게) */
export function vignette(scene: Scene, x: number, y: number, w: number, h: number): GameObjects.Image {
  const key = `fx-vignette-${w}x${h}`;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, w, h);
    if (tex) {
      const ctx = tex.getContext();
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(w / h, 1);
      const g = ctx.createRadialGradient(0, 0, h * 0.42, 0, 0, h * 0.82);
      g.addColorStop(0, 'rgba(8,12,18,0)');
      g.addColorStop(1, 'rgba(8,12,18,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(-w, -h, w * 2, h * 2);
      ctx.restore();
      tex.refresh();
    }
  }
  return scene.add.image(x, y, key).setOrigin(0);
}

/**
 * 관문 칸 위에서 도는 소용돌이. 바깥 상자를 세로로 눌러(squash) 두고 안쪽을 돌리면 바닥에 누운 원처럼 보임.
 * 돌리기는 BoardView.update가 spin을 돌림
 */
export function gateSwirl(scene: Scene, x: number, y: number, r: number, color: number, squash: number): { box: GameObjects.Container; spin: GameObjects.Graphics } {
  const spin = scene.add.graphics();
  spin.fillStyle(color, 0.22).fillCircle(0, 0, r);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    spin.lineStyle(4, 0xffffff, 0.85).beginPath().arc(0, 0, r * 0.86, a, a + 1.25).strokePath();
    spin.lineStyle(3, color, 1).beginPath().arc(0, 0, r * 0.58, a + 0.6, a + 1.6).strokePath();
  }
  const box = scene.add.container(x, y, [spin]).setScale(1, squash);
  return { box, spin };
}
