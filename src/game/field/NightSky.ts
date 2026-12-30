import { BlendModes, type GameObjects, type Scene } from 'phaser';
import type { GameState } from '../../rules';
import { calm } from '../calm';
import { DAWN, lampLight, loadNight, mixColor, NightClock, skyColor } from '../night';
import { softCircle } from './MapFx';

const LAMP = 'fx-lamp';

/**
 * 긴 밤이 다가오는 판 [제안 2026-12-30, 꾸밈만]. 바닥 그림 위, 발판 아래에 두는 두 층:
 * 하늘빛을 곱하는 큰 네모 하나와, 말마다 발밑을 비추는 등불빛. 첫 등불이 켜지면 탑에서 빛이 번지며 밝아짐
 */
export class NightSky {
  readonly layer: GameObjects.Container;
  private sky: GameObjects.Rectangle;
  private lampLayer: GameObjects.Container;
  private lamps = new Map<string, GameObjects.Image>();
  private tower: GameObjects.Image | null = null;
  private clock = new NightClock();
  private level = 0;
  /** 지금 보이는 하늘빛과 등불 밝기 (천천히 따라감) */
  private color = 0xffffff;
  private light = 0;
  /** 바뀌는 중: 여기에서 저기로 */
  private fade: { color: number; light: number; toColor: number; toLight: number; at: number; ms: number } | null = null;
  /** 첫 등불이 켜진 탑 */
  private lit: { x: number; y: number } | null = null;
  private over = false;

  constructor(
    private scene: Scene,
    width: number,
    height: number,
    /** 칸 크기 */
    private size: number,
  ) {
    softCircle(scene, LAMP, 256, 'rgba(255,190,104,0.85)', 'rgba(255,150,60,0)');
    this.sky = scene.add.rectangle(0, 0, width, height, 0xffffff).setOrigin(0).setBlendMode(BlendModes.MULTIPLY);
    this.lampLayer = scene.add.container();
    this.layer = scene.add.container(0, 0, [this.sky, this.lampLayer]);
    this.paint();
  }

  /** 판이 바뀔 때마다. instant면 바로 (처음 그릴 때) */
  sync(s: GameState, instant = false): void {
    this.level = this.clock.at(s);
    this.over = s.pending.kind === 'over' && !s.forfeit;
    this.aim(instant ? 0 : 1600);
  }

  /** 켬끔을 바꾼 뒤 */
  refresh(): void {
    this.aim(500);
  }

  /** 첫 등불이 켜짐: 탑에서 빛이 번지고 밤이 걷힘 */
  lightTower(x: number, y: number): void {
    this.lit = { x, y };
    if (!loadNight()) return;
    this.aim(1500);
    if (calm() || !this.tower) return;
    const { scaleX, scaleY } = this.tower;
    this.tower.setScale(scaleX * 0.15, scaleY * 0.15);
    this.scene.tweens.add({ targets: this.tower, scaleX, scaleY, duration: 1100, ease: 'Cubic.easeOut' });
  }

  private aim(ms: number): void {
    const on = loadNight();
    const dawn = on && this.over && !!this.lit;
    const toColor = !on ? 0xffffff : dawn ? DAWN : skyColor(this.level);
    const toLight = !on || dawn ? 0 : lampLight(this.level);
    if (dawn && !this.tower && this.lit) {
      this.tower = this.scene.add.image(this.lit.x, this.lit.y, LAMP).setBlendMode(BlendModes.ADD).setDisplaySize(this.size * 9, this.size * 7);
      this.layer.add(this.tower);
    } else if (!dawn && this.tower) {
      this.scene.tweens.killTweensOf(this.tower);
      this.tower.destroy();
      this.tower = null;
    }
    if (ms === 0 || calm()) {
      this.fade = null;
      this.color = toColor;
      this.light = toLight;
      this.paint();
    } else if (toColor !== (this.fade?.toColor ?? this.color) || toLight !== (this.fade?.toLight ?? this.light)) {
      this.fade = { color: this.color, light: this.light, toColor, toLight, at: 0, ms };
    }
  }

  private paint(): void {
    // 한낮에는 그릴 것이 없음 (흰색을 곱하면 그대로)
    this.sky.setFillStyle(this.color).setVisible(this.color !== 0xffffff);
    this.lampLayer.setVisible(this.light > 0);
  }

  /** 매 장면: 하늘빛이 천천히 바뀌고 등불이 말을 따라감 */
  update(time: number, delta: number, tokens: Iterable<readonly [id: string, at: { x: number; y: number; visible: boolean }]>): void {
    const f = this.fade;
    if (f) {
      f.at = Math.min(f.ms, f.at + delta);
      const k = f.at / f.ms;
      this.color = mixColor(f.color, f.toColor, k);
      this.light = f.light + (f.toLight - f.light) * k;
      if (k === 1) this.fade = null;
      this.paint();
    }
    if (this.light <= 0) return;
    const still = calm();
    const all = [...tokens];
    const seen = new Set(all.map(([id]) => id));
    all.forEach(([id, at], i) => {
      let lamp = this.lamps.get(id);
      if (!lamp) {
        lamp = this.scene.add.image(0, 0, LAMP).setBlendMode(BlendModes.ADD).setDisplaySize(this.size * 3.4, this.size * 2.5);
        this.lampLayer.add(lamp);
        this.lamps.set(id, lamp);
      }
      // 불꽃처럼 조금씩 일렁임 (말마다 다르게)
      const flicker = still ? 1 : 0.93 + 0.05 * Math.sin(time * 0.0041 + i * 2.1) + 0.02 * Math.sin(time * 0.0173 + i);
      // 한 칸에 모여 선 말들은 빛을 나누어 가짐 (겹쳐서 하얗게 타지 않게)
      const crowd = all.filter(([, o]) => o.visible && Math.abs(o.x - at.x) < this.size && Math.abs(o.y - at.y) < this.size).length;
      lamp.setPosition(at.x, at.y).setAlpha((this.light * flicker * 0.85) / Math.max(1, crowd * 0.8)).setVisible(at.visible);
    });
    for (const [id, lamp] of this.lamps) {
      if (seen.has(id)) continue;
      lamp.destroy();
      this.lamps.delete(id);
    }
  }
}
