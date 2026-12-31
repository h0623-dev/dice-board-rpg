import { GameObjects, type Scene } from 'phaser';
import { calm } from '../calm';
import { mix } from '../theme';
import { softCircle } from './MapFx';

/** 전투 뒤에 펼칠 지형 그림: 그림 키와, 싸우는 칸이 그림에서 어디인지 (가로·세로 0~1) */
export interface BattleGround {
  key: string;
  u: number;
  v: number;
}

const GLOW = 'fx-battle-glow';
const VEIL = 'fx-battle-veil';
const THIN_VEIL = 'fx-battle-thin-veil';
const EMBER = 'fx-battle-ember';

/** 부드러운 빛·그늘 그림을 한 번만 만들어 둠 (그림 파일 없음) */
function ensure(scene: Scene): void {
  softCircle(scene, GLOW, 256, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  softCircle(scene, EMBER, 16, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  // 위아래는 어둡고 인물이 서는 가운데는 밝게. 싸움터 풍경 그림은 스스로 가운데가 밝으므로 얇게만 덮음
  shadeStrip(scene, VEIL, [[0, 0.86], [0.2, 0.5], [0.42, 0.16], [0.56, 0.3], [0.7, 0.74], [1, 0.94]]);
  shadeStrip(scene, THIN_VEIL, [[0, 0.4], [0.16, 0.16], [0.36, 0], [0.54, 0.06], [0.68, 0.44], [1, 0.84]]);
}

function shadeStrip(scene: Scene, key: string, stops: readonly (readonly [number, number])[]): void {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, 8, 256);
  if (!t) return;
  const g = t.context.createLinearGradient(0, 0, 0, 256);
  for (const [at, a] of stops) g.addColorStop(at, `rgba(14,7,18,${a})`);
  t.context.fillStyle = g;
  t.context.fillRect(0, 0, 8, 256);
  t.refresh();
}

/** 부드러운 빛 한 덩이 */
export function glow(scene: Scene, x: number, y: number, w: number, h: number, color: number, alpha: number): GameObjects.Image {
  ensure(scene);
  return scene.add.image(x, y, GLOW).setDisplaySize(w, h).setTint(color).setAlpha(alpha).setBlendMode('ADD');
}

/**
 * 전투 배경 [제안 2026-12-31]: 맵마다 그린 싸움터 풍경(view)을 깔고, 아직 없으면 싸우는 자리의 지형 그림을 크게 당겨 초점이 흐린 뒷배경으로 깔고,
 * 왼쪽은 공격 쪽 색, 오른쪽은 방어 쪽 색 빛으로 물들임. 불티가 떠오르고 배경은 천천히 다가옴 (움직임 줄이기면 멈춤).
 * x·y = 화면 왼쪽 위, 돌려주는 것들은 아래에서 위 순서
 */
export function battleBackdrop(scene: Scene, w: number, top: number, h: number, ground: BattleGround | null, colors: [number, number], view?: string): GameObjects.GameObject[] {
  ensure(scene);
  const out: GameObjects.GameObject[] = [scene.add.rectangle(0, top, w, h, 0x1a1020).setOrigin(0)];
  const cy = top + h * 0.42;
  const painted = view !== undefined && scene.textures.exists(view);
  if (painted) {
    // 싸움터 풍경 그림: 화면을 채우고 아주 천천히 다가옴
    const img = scene.add.image(w / 2, top + h / 2, view);
    const s = Math.max(w / img.width, h / img.height) * 1.03;
    const trim = () => img.setCrop(0, (top - (img.y - (img.height * img.scaleY) / 2)) / img.scaleY, img.width, h / img.scaleY);
    img.setScale(s);
    trim();
    out.push(img);
    if (!calm()) scene.tweens.add({ targets: img, scale: s * 1.06, duration: 9000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1, onUpdate: trim });
  } else if (ground && scene.textures.exists(ground.key)) {
    const img = scene.add.image(w / 2, cy, ground.key);
    const s = Math.max(2, (w * 1.15) / img.width, (h * 1.15) / img.height);
    // 싸우는 칸이 인물 발밑에 오게, 그러면서 그림 밖은 보이지 않게
    const [iw, ih] = [img.width * s, img.height * s];
    const x = Math.min(iw / 2 - 30, Math.max(w - iw / 2 + 30, w / 2 + (0.5 - ground.u) * iw));
    const y = Math.min(top + ih / 2 - 30, Math.max(top + h - ih / 2 + 30, cy + (0.5 - ground.v) * ih));
    img.setPosition(x, y).setScale(s).setTint(0xcfc4dc);
    // 위 단추 줄을 덮지 않게 무대 자리만 보임 (다가오는 동안에도)
    const trim = () => img.setCrop(0, (top - (y - (img.height * img.scaleY) / 2)) / img.scaleY, img.width, h / img.scaleY);
    trim();
    out.push(img);
    if (!calm()) scene.tweens.add({ targets: img, scale: s * 1.07, duration: 9000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1, onUpdate: trim });
  }
  colors.forEach((c, i) => {
    const x = i === 0 ? 0 : w;
    const side = mix(c, 0xffffff, 0.12);
    out.push(glow(scene, x, cy, w * 1.25, h * 0.85, side, painted ? 0.26 : 0.5), glow(scene, x, cy + h * 0.12, w * 0.9, h * 0.35, side, painted ? 0.26 : 0.35));
  });
  out.push(scene.add.image(w / 2, top + h / 2, painted ? THIN_VEIL : VEIL).setDisplaySize(w, h));
  // 인물 발밑에 고인 빛
  out.push(glow(scene, w / 2, top + h * 0.56, w * 1.15, h * 0.2, 0xffd9a0, 0.22));
  if (!calm()) out.push(embers(scene, 0, w, top + h * 0.55, top + h));
  return out;
}

/** 떠오르는 불티 (움직임 줄이기면 부르지 않음) */
export function embers(scene: Scene, left: number, right: number, top: number, bottom: number): GameObjects.Particles.ParticleEmitter {
  ensure(scene);
  return scene.add.particles(0, 0, EMBER, {
    x: { min: left, max: right },
    y: { min: top, max: bottom },
    lifespan: { min: 2600, max: 4800 },
    speedY: { min: -90, max: -34 },
    speedX: { min: -14, max: 14 },
    scale: { start: 0.62, end: 0 },
    alpha: { start: 0.9, end: 0 },
    tint: [0xffc46b, 0xff8a4a, 0xfff0c2],
    frequency: 130,
    blendMode: 'ADD',
  });
}
