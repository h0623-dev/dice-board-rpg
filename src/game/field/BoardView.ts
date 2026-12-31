import { GameObjects, Input, Scene } from 'phaser';
import { chessman, keeper as keeperDef, kindAt, tile as tileDef, type DiceSkin, type GameState, type MapDef, type TileId, type UnitState } from '../../rules';
import { assetId } from '../assets';
import { calm } from '../calm';
import { bigId, dress, wantSharp } from '../sharpArt';
import { clampScroll, coverFit, fitWorldToImage, MINI_H, MINI_W, thumbLayout, TICKER_H, worldLayout, type Rect, type WorldLayout } from '../layout';
import { loadThumbLeft } from '../thumb';
import { faceTexture } from '../portrait';
import { DieView } from './Dice';
import { bannerChip } from '../chrome';
import { sfx } from '../sfx';
import { haptics } from '../device';
import { CloudShadows, ensureFxTextures, gateSwirl, lightMotes, vignette } from './MapFx';
import { NightSky } from './NightSky';
import { drawSeatShape } from '../seatMark';
import { COLOR, playerColor, playerSeat, TILE_STYLE, button, personalName, text, onPress } from '../theme';

interface Token {
  c: GameObjects.Container;
  tile: TileId;
  /** 숨쉬기 움직임 위상 (유닛마다 다르게) */
  phase: number;
  /** 지금 움직일 차례면 발밑 빛 고리 */
  ring?: GameObjects.Container;
}

/** 아래쪽 한 줄 알림 띠 높이 (FieldScene이 그림) */
const MINI = { w: MINI_W, h: MINI_H, pad: 9 };
/** 판을 가까이 보는 배율 (원작·팬 리메이크처럼 발판 하나가 판 화면 너비의 약 1/7). 1 = 맵 전체를 멀리서 */
export const NEAR_ZOOM = 1.45;
/** 두 손가락으로 줄이고 키울 수 있는 범위 */
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.2;
/** 발판 아이콘을 세로로 누르는 비율 (1 = 똑바로 선 그림, 맵 눌림 0.62보다 덜 눌러 알아보기 쉽게) */
const ICON_SQUASH = 0.78;

/** 색을 어둡게 (발판 옆면) */
function shade(color: number, k: number): number {
  const r = Math.round(((color >> 16) & 0xff) * k);
  const g = Math.round(((color >> 8) & 0xff) * k);
  const b = Math.round((color & 0xff) * k);
  return (r << 16) | (g << 8) | b;
}

/**
 * 필드 판 (원작처럼 비스듬히 내려다본 큰 맵).
 * - 맵 전체를 world 상자에 그리고 화면 영역으로 잘라 보여 줌. 카메라가 움직이는 말을 따라가고, 끌어서 둘러볼 수 있음
 * - 칸은 두께 있는 육각형 발판, 팀원(최대 3명)이 한 발판에 함께 서고, 한 칸씩 뛰어 이동
 * - 왼쪽 아래 작은 전체 지도 (누르면 그곳으로)
 */
/** 그림자 말의 색 */
export const SHADE = 0x6a5a9c;

export class BoardView {
  readonly layout: WorldLayout;
  /** 맵 전체 (화면 영역으로 잘라 보임) */
  readonly world: GameObjects.Container;
  /** 이동 주사위와 말 위 효과를 올리는 층 */
  private readonly stageLayer: GameObjects.Container;
  /** 「내 그림자」 자리: 말을 어둡게 그림 */
  shade: number | null = null;
  onTileClick: ((id: TileId) => void) | null = null;
  onTileHover: ((id: TileId | null, x: number, y: number) => void) | null = null;

  private view: Rect;
  private tileLayer: GameObjects.Container;
  private markLayer: GameObjects.Container;
  private pieceLayer: GameObjects.Container;
  private fxLayer: GameObjects.Container;
  /** 닿는 칸: 칸 테두리 (말 아래) · 확률 글 (말보다 앞에) */
  private reachPads: GameObjects.Graphics;
  private reachLayer: GameObjects.Container;
  private highlightTween: Phaser.Tweens.Tween | null = null;
  private tokens = new Map<string, Token>();
  private lastTiles = '';
  /** 화면 px 단위 (배율이 들어간 world의 왼쪽 위) */
  private scroll = { x: 0, y: 0 };
  /** world 배율. 칸 좌표(layout.pos)는 배율 1 기준이고 화면에는 zoom배로 보임 */
  private zoom = NEAR_ZOOM;
  /** 카메라가 가운데로 가져갈 월드 점 (부드럽게 따라감) */
  private camTarget: { x: number; y: number } | null = null;
  private follow: GameObjects.Container | null = null;
  private drag = { down: false, moved: false, px: 0, py: 0, sx: 0, sy: 0 };
  private mini!: { box: GameObjects.Container; dots: GameObjects.Graphics; ghost: GameObjects.Graphics; frame: GameObjects.Rectangle; s: number; x: number; y: number; zoomBtn: GameObjects.Container };
  /** 맵 그림이 화면보다 작을 때 둘레를 채우는 어두운 그림 */
  private around: GameObjects.Image | null = null;
  /** 전투 무대가 덮은 동안: 판을 끌거나 벌리지 않음 */
  frozen = false;
  private clouds!: CloudShadows;
  /** 긴 밤이 다가오는 판: 바닥 그림만 저물고 발판·말은 그대로 */
  private night: NightSky;
  private synced = false;
  private swirls: GameObjects.Graphics[] = [];
  /** 지난 기록 잔상: 말 뒤에 반투명하게 서 있음 (칸을 차지하지 않음) */
  private ghostLayer!: GameObjects.Container;
  private ghost: { c: GameObjects.Container; label: GameObjects.Text; tile: TileId } | null = null;
  /** 발밑 빛 고리를 둘 유닛 (지금 움직일 차례) */
  private active = new Set<string>();
  /** 전투 무대가 열린 동안 숨기는 유닛 (무대 위 발판에 같은 캐릭터가 서므로 두 번 보이지 않게) */
  private hidden = new Set<string>();
  /** 말이 보는 쪽 (참이면 오른쪽). 마지막으로 움직인 쪽을 그대로 봄 */
  private facing = new Map<string, boolean>();
  /** 두 손가락 벌리기·오므리기 */
  private pinch: { d: number; zoom: number } | null = null;

  constructor(
    private scene: Scene,
    private map: MapDef,
    /** 판이 보이는 자리 (아래 한 줄 알림 포함). 아래 칸이 오르내리면 setBottom으로 바뀜 */
    private area: Rect,
    /** 맵 그림을 그리는 맨 아래 (아래 칸 뒤까지 이어 그려 두면 칸이 접힐 때 비지 않음) */
    floor = area.y + area.h,
  ) {
    this.view = { ...area, h: area.h - TICKER_H };
    // 지형 그림이 있으면 맵을 그림 비율로 넓혀 섬 전체(가장자리 절벽·구름)가 보이게
    const bg = scene.textures.exists(assetId.map(map.id)) ? scene.textures.get(assetId.map(map.id)).getSourceImage() : null;
    this.layout = bg ? fitWorldToImage(worldLayout(map), bg.width, bg.height) : worldLayout(map);
    this.world = scene.add.container(area.x, area.y);
    const full = floor - area.y;
    const mask = scene.make.graphics({}, false).fillStyle(0xffffff).fillRect(area.x, area.y, area.w, full).createGeometryMask();
    this.world.setMask(mask);
    if (bg) {
      const f = coverFit(area.w * 1.3, full * 1.3, bg.width, bg.height);
      this.around = scene.add.image(area.x + area.w / 2, area.y + full / 2, assetId.map(map.id)).setScale(f.scale).setTint(0x4a4658).setMask(mask);
      scene.children.moveBelow(this.around, this.world);
    }
    ensureFxTextures(scene);
    this.drawGround();
    this.drawPaths();
    const cloudLayer = scene.add.container();
    this.world.add(cloudLayer);
    this.clouds = new CloudShadows(scene, cloudLayer, this.layout.width, this.layout.height);
    this.night = new NightSky(scene, this.layout.width, this.layout.height, this.layout.unit);
    this.tileLayer = scene.add.container();
    this.fxLayer = scene.add.container();
    this.markLayer = scene.add.container();
    this.ghostLayer = scene.add.container();
    this.pieceLayer = scene.add.container();
    this.reachPads = scene.add.graphics();
    this.reachLayer = scene.add.container();
    this.stageLayer = scene.add.container();
    const motes = calm() ? [] : [lightMotes(scene, this.layout.width, this.layout.height)];
    this.world.add([this.night.layer, this.tileLayer, this.reachPads, this.fxLayer, this.markLayer, this.ghostLayer, this.pieceLayer, ...motes, this.reachLayer, this.stageLayer]);
    this.drawHitZones();
    this.world.bringToTop(this.stageLayer);
    vignette(scene, area.x, area.y, area.w, full).setDepth(4);
    this.drawMinimap();
    this.setupInput();
    const start = this.layout.pos[map.start];
    this.setScroll(this.centerScroll(start.x, start.y));
    scene.events.on('update', this.update, this);
    scene.events.once('shutdown', () => scene.events.off('update', this.update, this));
  }

  /** 칸의 화면 좌표 (말풍선 위치 등) */
  pos(id: TileId): { x: number; y: number } {
    const p = this.layout.pos[id];
    return { x: this.area.x - this.scroll.x + p.x * this.zoom, y: this.area.y - this.scroll.y + p.y * this.zoom };
  }

  /** 지금 world 배율 */
  get zoomLevel(): number {
    return this.zoom;
  }

  /** 칸의 월드 좌표 */
  worldPos(id: TileId): { x: number; y: number } {
    return this.layout.pos[id];
  }

  // ─── 사진 [제안 2026-12-29] ────────────────────────

  /** 사진에 담기는 자리: 지금 보이는 판 (아래 한 줄 알림 빼고) */
  get photoArea(): Rect {
    return this.view;
  }

  /** 지금 보이는 판(전투 중이면 무대)을 k배 촘촘하게 그림판 왼쪽 위에 그림. 닿는 칸 표시와 hide에 준 것(전투 무대의 단추·안내)은 빠짐 */
  drawPhoto(rt: GameObjects.RenderTexture, k: number, hide: readonly (GameObjects.Text | GameObjects.Container)[] = [], stage: GameObjects.Container | null = null): void {
    if (stage) {
      // 전투 중이면 화면을 덮은 무대를 담음
      const seen = hide.map((o) => o.visible);
      hide.forEach((o) => o.setVisible(false));
      stage.setScale(k);
      rt.fill(0x24170e).draw(stage, -this.view.x * k, -this.view.y * k);
      stage.setScale(1);
      hide.forEach((o, i) => o.setVisible(seen[i]));
      return;
    }
    const w = this.world;
    const { x, y, scale, mask } = w;
    const extras = [this.reachPads, this.reachLayer, ...hide];
    const seen = extras.map((o) => o.visible);
    extras.forEach((o) => o.setVisible(false));
    // 판 자리에만 보이게 하는 가림은 화면 자리 기준이라 잠깐 떼고, 바로 되돌림
    w.mask = null as never;
    w.setScale(this.zoom * k);
    rt.fill(0x24170e).draw(w, -this.scroll.x * k, -this.scroll.y * k);
    w.mask = mask;
    w.setPosition(x, y).setScale(scale);
    extras.forEach((o, i) => o.setVisible(seen[i]));
  }

  // ─── 카메라 ───────────────────────────────────────

  private setScroll(s: { x: number; y: number }): void {
    this.scroll = s;
    this.world.setPosition(Math.round(this.area.x - s.x), Math.round(this.area.y - s.y)).setScale(this.zoom);
    this.fitLand();
    this.around?.setVisible(this.layout.width * this.zoom < this.view.w + 4 || this.layout.height * this.zoom < this.view.h + 4);
    this.placeFrame();
  }

  /** 전체 지도의 흰 네모: 지금 보이는 자리 (지도 상자 밖으로는 나가지 않게) */
  private placeFrame(): void {
    const m = this.mini;
    if (!m) return;
    const k = m.s / this.zoom;
    const [x0, y0] = [Math.max(0, this.scroll.x), Math.max(0, this.scroll.y)];
    const [x1, y1] = [Math.min(this.layout.width * this.zoom, this.scroll.x + this.view.w), Math.min(this.layout.height * this.zoom, this.scroll.y + this.view.h)];
    m.frame.setPosition(m.x + x0 * k, m.y + y0 * k).setSize((x1 - x0) * k, (y1 - y0) * k);
  }

  /** 아래 칸이 오르내리면 판이 보이는 맨 아래를 옮김. 보던 가운데가 그대로 가운데에 오게 하고 전체 지도도 따라감 */
  setBottom(y: number): void {
    const h = y - this.area.y;
    if (h === this.area.h) return;
    const gone = this.area.h - h;
    this.area = { ...this.area, h };
    this.view = { ...this.view, h: h - TICKER_H };
    this.mini.box.y -= gone;
    this.setScroll(this.clampS(this.scroll.x, this.scroll.y + gone / 2));
  }

  /** 배율이 들어간 맵 크기 안에서 scroll을 묶음 (맵 밖은 안 보이게) */
  private clampS(x: number, y: number): { x: number; y: number } {
    return clampScroll(x, y, this.view, { width: this.layout.width * this.zoom, height: this.layout.height * this.zoom });
  }

  /** 월드 점(배율 1 좌표)을 화면 가운데에 두는 scroll */
  private centerScroll(x: number, y: number): { x: number; y: number } {
    return this.clampS(x * this.zoom - this.view.w / 2, y * this.zoom - this.view.h / 2);
  }

  /** 가까이 ↔ 전체 보기. 지금 화면 가운데를 유지 */
  setZoom(z: number): void {
    const cx = (this.scroll.x + this.view.w / 2) / this.zoom;
    const cy = (this.scroll.y + this.view.h / 2) / this.zoom;
    this.zoom = z;
    this.setScroll(this.centerScroll(cx, cy));
    this.sizeReach();
    this.mini?.zoomBtn && ((this.mini.zoomBtn.getAt(1) as GameObjects.Text).setText(z > 1.05 ? '전체 보기' : '가까이'));
  }

  /** 이 칸들이 모두 보일 만큼만 멀어지고 그 가운데를 비춤 (이미 다 들어오면 배율은 그대로). top = 위쪽에서 가려진 높이 */
  fitTiles(ids: readonly TileId[], top = 0): void {
    if (ids.length === 0) return;
    const u = this.layout.unit;
    const at = ids.map((id) => this.layout.pos[id]);
    const [x0, x1] = [Math.min(...at.map((p) => p.x)) - u, Math.max(...at.map((p) => p.x)) + u];
    // 위로는 서 있는 말의 키만큼 더
    const [y0, y1] = [Math.min(...at.map((p) => p.y)) - u * 1.4, Math.max(...at.map((p) => p.y)) + u * 0.8];
    // 아래쪽 단추 줄과 전체 지도에 가리는 만큼은 비움
    const covered = this.view.y + this.view.h - this.mini.zoomBtn.y - this.mini.box.y;
    const z = Math.max(MIN_ZOOM, Math.min(this.zoom, this.view.w / (x1 - x0), (this.view.h - covered - top) / (y1 - y0)));
    if (z < this.zoom) this.setZoom(z);
    this.focusWorld((x0 + x1) / 2, (y0 + y1) / 2 + (covered - top) / 2 / this.zoom);
  }

  /** 월드 점을 화면 가운데로 (부드럽게). instant면 바로 */
  focusWorld(x: number, y: number, instant = false): void {
    this.follow = null;
    this.camTarget = { x, y };
    if (instant) this.setScroll(this.centerScroll(x, y));
  }

  focusTile(id: TileId, instant = false): void {
    const p = this.layout.pos[id];
    this.focusWorld(p.x, p.y - this.layout.unit * 0.4, instant);
  }

  /** 전투 뒤에 펼칠 풍경: 이 칸 둘레의 지형 그림 */
  ground(id: TileId): { key: string; u: number; v: number } | null {
    const key = assetId.map(this.map.id);
    if (!this.scene.textures.exists(key)) return null;
    const p = this.layout.pos[id];
    const img = this.scene.textures.get(key).getSourceImage();
    const f = coverFit(this.layout.width, this.layout.height, img.width, img.height);
    return { key, u: (p.x - f.x) / (img.width * f.scale), v: (p.y - f.y) / (img.height * f.scale) };
  }

  private update(time: number, delta: number): void {
    this.animate(time, delta);
    this.night.update(time, delta, this.lampSpots());
    if (this.drag.moved) return;
    const target = this.follow ? { x: this.follow.x, y: this.follow.y - this.layout.unit * 0.4 } : this.camTarget;
    if (!target) return;
    const want = this.centerScroll(target.x, target.y);
    const [dx, dy] = [want.x - this.scroll.x, want.y - this.scroll.y];
    // 움직임 줄이기: 판이 미끄러지지 않게, 말이 화면 가장자리에 가까워졌을 때만 한 번에 옮김
    if (calm()) {
      if (!this.follow) this.camTarget = null;
      if (!this.follow || Math.abs(dx) > this.view.w * 0.3 || Math.abs(dy) > this.view.h * 0.3) this.setScroll(want);
      return;
    }
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
      if (!this.follow) this.camTarget = null;
      return;
    }
    const k = this.follow ? 0.22 : 0.16;
    this.setScroll({ x: this.scroll.x + dx * k, y: this.scroll.y + dy * k });
  }

  /** 등불을 비출 자리: 서 있는 말의 발밑 */
  private *lampSpots(): Iterable<readonly [string, GameObjects.Container]> {
    for (const [id, t] of this.tokens) yield [id, t.c];
  }

  /** 밤 켬끔을 바꾼 뒤 */
  refreshNight(): void {
    this.night.refresh();
  }

  /** 구름이 흐르고, 관문이 돌고, 서 있는 말이 숨쉬고, 차례인 팀 발밑 고리가 맥박침 */
  private animate(time: number, delta: number): void {
    if (calm()) return;
    this.clouds.update(delta);
    for (const sw of this.swirls) sw.rotation += delta * 0.0024;
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.006);
    for (const t of this.tokens.values()) {
      if (t.c !== this.follow) t.c.setScale(1, 1 + 0.018 * Math.sin(time * 0.0032 + t.phase));
      t.ring?.setAlpha(0.55 + 0.45 * pulse).setScale(0.92 + 0.12 * pulse, (0.92 + 0.12 * pulse) * this.layout.squash);
    }
  }

  /** 지금 움직일 유닛 발밑에 빛 고리 (없으면 빈 배열) */
  setActive(unitIds: readonly string[]): void {
    this.active = new Set(unitIds);
    for (const [id, t] of this.tokens) this.applyRing(id, t);
  }

  /** 이 유닛들의 말을 숨김 (빈 배열이면 모두 다시 보임) */
  hideUnits(unitIds: readonly string[]): void {
    this.hidden = new Set(unitIds);
    for (const [id, t] of this.tokens) t.c.setVisible(!this.hidden.has(id));
  }

  private applyRing(id: string, t: Token): void {
    const want = this.active.has(id);
    if (!want && t.ring) {
      t.ring.destroy();
      t.ring = undefined;
    } else if (want && !t.ring) {
      const r = this.layout.unit * 0.5;
      const g = this.scene.add.graphics();
      g.fillStyle(0xfff1a8, 0.28).fillCircle(0, 0, r);
      g.lineStyle(4, 0xffe066, 1).strokeCircle(0, 0, r);
      g.lineStyle(2, 0xffffff, 0.9).strokeCircle(0, 0, r * 0.78);
      t.ring = this.scene.add.container(0, 0, [g]).setScale(1, this.layout.squash);
      t.c.addAt(t.ring, 0);
    }
  }

  private inView(p: Input.Pointer): boolean {
    const v = this.view;
    return !this.frozen && p.x >= v.x && p.x <= v.x + v.w && p.y >= v.y && p.y <= v.y + v.h;
  }

  private inMini(p: Input.Pointer): boolean {
    const { mini } = thumbLayout(this.area, loadThumbLeft());
    return p.x >= mini.x && p.x <= mini.x + mini.w && p.y >= mini.y && p.y <= mini.y + mini.h;
  }

  /** 판을 끌면 둘러보기 (10px 넘게 움직여야 끌기로 봄, 아니면 칸 누르기) */
  private setupInput(): void {
    const input = this.scene.input;
    const twoFingers = () => {
      const ps = [input.pointer1, input.pointer2];
      return ps.every((q) => q && q.isDown) ? ps : null;
    };
    input.on('pointerdown', (p: Input.Pointer) => {
      const two = twoFingers();
      if (two && this.inView(two[0]) && this.inView(two[1])) {
        this.pinch = { d: Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y), zoom: this.zoom };
        this.drag.down = false;
        this.drag.moved = true;
        return;
      }
      this.drag.moved = false;
      if (!this.inView(p) || this.inMini(p)) return;
      this.drag = { down: true, moved: false, px: p.x, py: p.y, sx: this.scroll.x, sy: this.scroll.y };
    });
    input.on('pointermove', (p: Input.Pointer) => {
      const two = this.pinch && twoFingers();
      if (two && this.pinch) {
        const d = Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y);
        if (this.pinch.d > 20) this.setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, (this.pinch.zoom * d) / this.pinch.d)));
        this.follow = null;
        this.camTarget = null;
        return;
      }
      const d = this.drag;
      if (!d.down || !p.isDown) return;
      if (!d.moved && Math.hypot(p.x - d.px, p.y - d.py) < 10) return;
      d.moved = true;
      this.follow = null;
      this.camTarget = null;
      this.setScroll(this.clampS(d.sx - (p.x - d.px), d.sy - (p.y - d.py)));
    });
    input.on('pointerup', () => {
      if (this.pinch && !twoFingers()) this.pinch = null;
      this.drag.down = false;
      this.scene.time.delayedCall(0, () => (this.drag.moved = false));
    });
  }

  // ─── 고정 요소 ─────────────────────────────────────

  private drawGround(): void {
    const { width, height } = this.layout;
    const key = assetId.map(this.map.id);
    if (this.scene.textures.exists(key)) {
      // 꽉 채워 가운데 맞춤 = 배치 안내도(scripts/map-guide.ts)와 같은 좌표
      const img = this.scene.add.image(0, 0, key).setOrigin(0);
      const fit = coverFit(width, height, img.width, img.height);
      img.setScale(fit.scale).setPosition(fit.x, fit.y);
      this.world.add(img);
      this.sharpGround(key, img, fit.scale);
    } else {
      // 지형 그림이 오기 전: 단색 땅
      this.world.add(this.scene.add.rectangle(0, 0, width, height, 0x2e4a32).setOrigin(0));
      this.world.add(text(this.scene, 16, 12, '지형 그림 대기 중 (map-bg)', 15, '#7f9f86'));
    }
  }

  /** 가까이 볼 때 덮는 또렷한 지형 그림. 멀리 볼 때는 큰 그림이 자글거려서 원래 그림을 씀 */
  private land: { img: GameObjects.Image; base: number } | null = null;

  private sharpGround(key: string, under: GameObjects.Image, base: number): void {
    // 다른 맵의 큰 그림은 메모리에서 내림 (한 장에 25메가)
    for (const k of this.scene.textures.getTextureKeys()) if (k.startsWith(bigId('map-bg-')) && k !== bigId(key)) this.scene.textures.remove(k);
    const lay = (big: string, fade: boolean) => {
      if (!under.active) return;
      const img = this.scene.add.image(under.x, under.y, big).setOrigin(0);
      img.setScale((under.width * under.scaleX) / img.width);
      this.world.addAt(img, this.world.getIndex(under) + 1);
      this.land = { img, base };
      this.fitLand();
      if (fade && img.visible) this.scene.tweens.add({ targets: img.setAlpha(0), alpha: 1, duration: 300 });
    };
    if (wantSharp(this.scene, key, (big) => lay(big, true))) lay(bigId(key), false);
  }

  private fitLand(): void {
    this.land?.img.setVisible((this.land.base * this.zoom * this.scene.game.canvas.width) / this.scene.scale.width > 1.15);
  }

  /** 발판 아래로 이어지는 흙길 */
  private drawPaths(): void {
    const g = this.scene.add.graphics();
    const u = this.layout.unit;
    for (const [width, color, alpha] of [
      [u * 0.7, 0x3b2f1f, 0.45],
      [u * 0.48, 0x8a7350, 0.5],
    ] as const) {
      g.lineStyle(width, color, alpha);
      for (const t of this.map.tiles) {
        for (const n of t.next) {
          const [a, b] = [this.layout.pos[t.id], this.layout.pos[n]];
          g.lineBetween(a.x, a.y + 6, b.x, b.y + 6);
        }
      }
    }
    this.world.add(g);
  }

  private drawHitZones(): void {
    const u = this.layout.unit;
    for (const t of this.map.tiles) {
      const p = this.layout.pos[t.id];
      const zone = this.scene.add.zone(p.x, p.y, u * 0.92, u * this.layout.squash * 0.92 + 10).setInteractive({ useHandCursor: false });
      zone.on('pointerover', (ptr: Input.Pointer) => this.inView(ptr) && this.onTileHover?.(t.id, this.pos(t.id).x, this.pos(t.id).y));
      zone.on('pointerout', () => this.onTileHover?.(null, 0, 0));
      onPress(zone, (ptr) => {
        if (!this.drag.moved && this.inView(ptr)) this.onTileClick?.(t.id);
      });
      this.world.add(zone);
    }
  }

  private drawMinimap(): void {
    const { width, height } = this.layout;
    const s = Math.min((MINI.w - MINI.pad * 2) / width, (MINI.h - MINI.pad * 2) / height);
    const { mini, zoom } = thumbLayout(this.area, loadThumbLeft());
    const [bx, by] = [mini.x, mini.y];
    const x = bx + MINI.pad + (MINI.w - MINI.pad * 2 - width * s) / 2;
    const y = by + MINI.pad + (MINI.h - MINI.pad * 2 - height * s) / 2;
    const bg = this.scene.add.rectangle(bx, by, MINI.w, MINI.h, 0x1a1009, 0.92).setOrigin(0).setStrokeStyle(3, COLOR.brass).setInteractive();
    const g = this.scene.add.graphics();
    // 길: 어두운 테 위에 밝은 선, 그 위에 칸마다 제 색의 점
    for (const [w, color, alpha] of [[6, 0x1a1009, 0.75], [3, 0xfff1cf, 0.95]] as const) {
      g.lineStyle(w, color, alpha);
      for (const t of this.map.tiles) {
        for (const n of t.next) {
          const [a, b] = [this.layout.pos[t.id], this.layout.pos[n]];
          g.lineBetween(x + a.x * s, y + a.y * s, x + b.x * s, y + b.y * s);
        }
      }
    }
    for (const t of this.map.tiles) {
      if (t.kind === 'empty' || t.kind === 'deco' || t.kind === 'goal') continue;
      g.fillStyle(TILE_STYLE[t.kind].color, 1).fillCircle(x + this.layout.pos[t.id].x * s, y + this.layout.pos[t.id].y * s, 2.6);
    }
    const goal = this.map.tiles.filter((t) => t.kind === 'goal');
    for (const t of goal) {
      const [gx, gy] = [x + this.layout.pos[t.id].x * s, y + this.layout.pos[t.id].y * s];
      g.fillStyle(0x1a1009, 1).fillCircle(gx, gy, 7).fillStyle(COLOR.goldN, 1).fillCircle(gx, gy, 5);
    }
    const start = this.layout.pos[this.map.start];
    g.fillStyle(0x5fa8d3, 1).fillCircle(x + start.x * s, y + start.y * s, 4);
    const dots = this.scene.add.graphics();
    const ghost = this.scene.add.graphics();
    const frame = this.scene.add
      .rectangle(x, y, this.view.w * s, this.view.h * s)
      .setOrigin(0)
      .setStrokeStyle(2, 0xffffff, 0.9);
    // 가까이 ↔ 전체 보기 (전체 지도 바로 위)
    const zoomBtn = button(this.scene, zoom.x, zoom.y, this.zoom > 1 ? '전체 보기' : '가까이', () => this.setZoom(this.zoom > 1.05 ? 1 : NEAR_ZOOM), {
      w: zoom.w,
      h: zoom.h,
      size: 16,
      align: 'center',
      color: COLOR.subtle,
    });
    const land = this.miniLand(MINI.w - 6, MINI.h - 6, { x: x - bx - 3, y: y - by - 3, s });
    const box = this.scene.add.container(0, 0, [bg, ...(land ? [land.setPosition(bx + 3, by + 3)] : []), g, ghost, dots, frame, zoomBtn]).setDepth(150);
    this.mini = { box, dots, ghost, frame, s, x, y, zoomBtn };
    bg.on('pointerdown', (p: Input.Pointer) => this.focusWorld((p.x - x) / s, (p.y - box.y - y) / s));
  }

  /**
   * 작은 지도에 까는 맵 그림. 큰 그림을 그대로 줄이면 자글거려서 작은 텍스처로 한 번만 곱게 줄여 둠.
   * 맵이 상자보다 좁으면 남는 양옆도 같은 그림으로 채움
   */
  private miniLand(w: number, h: number, at: { x: number; y: number; s: number }): GameObjects.Image | null {
    const src = assetId.map(this.map.id);
    const tex = this.scene.textures;
    if (!tex.exists(src)) return null;
    const key = `mini-${this.map.id}`;
    if (!tex.exists(key)) {
      const canvas = tex.createCanvas(key, w * 2, h * 2);
      if (!canvas) return null;
      const c = canvas.context;
      const pic = tex.get(src).getSourceImage() as HTMLImageElement;
      const fit = coverFit(this.layout.width, this.layout.height, pic.width, pic.height);
      const k = at.s * 2;
      const draw = (scale: number, dx: number, dy: number) => c.drawImage(pic, dx, dy, pic.width * scale, pic.height * scale);
      c.imageSmoothingQuality = 'high';
      const cover = Math.max((w * 2) / pic.width, (h * 2) / pic.height);
      draw(cover, (w * 2 - pic.width * cover) / 2, (h * 2 - pic.height * cover) / 2);
      c.fillStyle = 'rgba(20,12,6,0.6)';
      c.fillRect(0, 0, w * 2, h * 2);
      c.save();
      c.beginPath();
      c.rect(at.x * 2, at.y * 2, this.layout.width * k, this.layout.height * k);
      c.clip();
      draw(fit.scale * k, at.x * 2 + fit.x * k, at.y * 2 + fit.y * k);
      c.restore();
      c.fillStyle = 'rgba(20,12,6,0.28)';
      c.fillRect(0, 0, w * 2, h * 2);
      canvas.refresh();
    }
    return this.scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(w, h);
  }

  /** 굴리기 자리를 바꾼 뒤 전체 지도와 보기 단추를 반대쪽에 다시 그림 (잔상 점은 setGhost가 다시) */
  redrawMinimap(s: GameState, visible: boolean): void {
    this.mini.box.destroy();
    this.drawMinimap();
    this.setScroll(this.scroll);
    this.drawMiniUnits(s);
    this.setMinimapVisible(visible);
  }

  /** 전투 무대가 열려 있는 동안은 전체 지도를 숨김 */
  setMinimapVisible(v: boolean): void {
    this.mini.box.setVisible(v);
  }

  private drawMiniUnits(s: GameState): void {
    const m = this.mini;
    m.dots.clear();
    for (const u of s.units) {
      const p = this.layout.pos[u.tile];
      drawSeatShape(m.dots, playerSeat(u.owner), m.x + p.x * m.s, m.y + p.y * m.s, 5, playerColor(u.owner), 1);
    }
  }

  // ─── 상태 반영 ─────────────────────────────────────

  /** 칸 종류(그림자 표식 등), 수문장, 폭탄, 말을 상태에 맞게 다시 그림 */
  sync(s: GameState): void {
    this.night.sync(s, !this.synced);
    this.synced = true;
    this.drawTiles(s);
    this.drawMarks(s);
    this.drawUnits(s);
    this.drawMiniUnits(s);
  }

  /** 육각형 꼭짓점 (뾰족한 쪽이 좌우). 세로는 눌러서 비스듬히 본 모양 */
  private hexPoints(cx: number, cy: number, r: number, dy = 0): { x: number; y: number }[] {
    const ry = r * this.layout.squash;
    return [0, 60, 120, 180, 240, 300].map((d) => ({ x: cx + r * Math.cos((d * Math.PI) / 180), y: cy + dy + ry * Math.sin((d * Math.PI) / 180) }));
  }

  /** 두께 있는 육각 발판 */
  private drawPad(g: GameObjects.Graphics, cx: number, cy: number, r: number, color: number, thick: number): void {
    const top = this.hexPoints(cx, cy, r);
    const lower = [top[0], top[1], top[2], top[3]];
    const side = [...lower, ...lower.map((p) => ({ x: p.x, y: p.y + thick })).reverse()];
    g.fillStyle(0x1a1009, 0.35).fillPoints(this.hexPoints(cx + 3, cy, r * 1.02, thick + 4), true);
    g.fillStyle(shade(color, 0.5), 1).fillPoints(side, true);
    g.lineStyle(2, 0x2a1d10, 1).strokePoints(side, true);
    g.fillStyle(color, 1).fillPoints(top, true);
    g.lineStyle(2, 0xffffff, 0.28).strokePoints(this.hexPoints(cx, cy, r * 0.8), true);
    g.lineStyle(2, 0x2a1d10, 1).strokePoints(top, true);
  }

  private drawTiles(s: GameState): void {
    const sig = JSON.stringify(s.overrides);
    if (sig === this.lastTiles && this.tileLayer.length > 0) return;
    this.lastTiles = sig;
    this.tileLayer.removeAll(true);
    this.swirls = [];
    const u = this.layout.unit;
    const g = this.scene.add.graphics();
    this.tileLayer.add(g);
    const tiles = [...this.map.tiles].sort((a, b) => this.layout.pos[a.id].y - this.layout.pos[b.id].y);
    for (const t of tiles) {
      const kind = kindAt(s, t.id);
      const style = TILE_STYLE[kind];
      const p = this.layout.pos[t.id];
      // 출발·도착은 모두가 모이는 곳이라 조금 큰 발판
      const big = kind === 'start' || kind === 'goal';
      this.drawPad(g, p.x, p.y, u * (big ? 0.6 : 0.49), style.color, u * 0.15);
      if (kind.startsWith('gate-')) {
        const sw = gateSwirl(this.scene, p.x, p.y, u * 0.4, style.color, this.layout.squash);
        this.tileLayer.add(sw.box);
        this.swirls.push(sw.spin);
      }
      const icon = assetId.tile(kind);
      if (this.scene.textures.exists(icon)) {
        // 발판 윗면에 새긴 문양처럼: 조금 눌러서(비스듬히 본 느낌) 가운데보다 살짝 위
        const size = u * (big ? 0.78 : 0.7);
        const img = this.scene.add.image(p.x, p.y - u * 0.04, icon).setDisplaySize(size, size * ICON_SQUASH);
        // 관문은 흰 소용돌이 하나에 칸 색을 입힘
        if (kind.startsWith('gate-')) img.setTint(style.color);
        this.tileLayer.add(img);
        // 질주는 같은 아이콘에 +3 / +4 숫자
        if (kind === 'dash3' || kind === 'dash4') {
          this.tileLayer.add(
            text(this.scene, p.x + u * 0.24, p.y + u * 0.1, style.label, Math.round(u * 0.2), '#ffffff', { fontStyle: 'bold', stroke: '#1d3b12', strokeThickness: 4 }).setOrigin(0.5),
          );
        }
      } else if (style.label) {
        const size = Math.round(u * (style.label.length >= 3 ? 0.17 : 0.21));
        this.tileLayer.add(text(this.scene, p.x, p.y, style.label, size, style.light ? '#2a1d10' : '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      }
    }
  }

  private drawMarks(s: GameState): void {
    this.markLayer.removeAll(true);
    const u = this.layout.unit;
    for (const b of s.bombs) {
      const p = this.layout.pos[b];
      this.markLayer.add(this.scene.add.circle(p.x + u * 0.3, p.y - u * 0.12, 10, 0x111111).setStrokeStyle(2, 0xff5a36));
      this.markLayer.add(text(this.scene, p.x + u * 0.3, p.y - u * 0.12, '폭', 14, '#ffffff').setOrigin(0.5));
    }
    for (const k of s.keepers) {
      const def = keeperDef(k.keeper);
      const p = this.layout.pos[k.tile];
      const key = assetId.keeper(k.keeper);
      if (this.scene.textures.exists(key)) {
        // 발밑 그림자 (땅에 붙어 보이게)
        this.markLayer.add(this.scene.add.ellipse(p.x, p.y + 2, u * 0.86, u * 0.86 * this.layout.squash * 0.7, 0x000000, 0.32));
        const img = this.scene.add.image(p.x, p.y + 4, key).setOrigin(0.5, 0.92);
        // 등급이 높을수록 크게 (C 1.35칸, B 1.6칸, A 1.85칸 높이)
        img.setScale((u * { C: 1.35, B: 1.6, A: 1.85 }[def.grade]) / img.height);
        this.markLayer.add(img);
      } else {
        const r = u * 0.34;
        const cy = p.y - u * 0.45;
        this.markLayer.add(this.scene.add.polygon(p.x, cy, [r, 0, 2 * r, r, r, 2 * r, 0, r], 0x8d0801).setStrokeStyle(3, 0x2a0a06));
        this.markLayer.add(text(this.scene, p.x, cy, def.name.slice(0, 1), Math.round(u * 0.28), '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      }
      this.markLayer.add(text(this.scene, p.x, p.y + u * 0.26, `방${def.defense}`, 14, '#ffd6d6', { backgroundColor: '#3a0a06', padding: { x: 3, y: 0 } }).setOrigin(0.5, 0));
    }
  }

  /** 지난 기록 잔상을 이 칸에 세움 (null이면 지움). 옮길 때는 미끄러지듯 날아감 */
  setGhost(g: { who: string; tile: TileId; label: string } | null): void {
    const m = this.mini;
    m.ghost.clear();
    if (!g) {
      this.ghost?.c.destroy();
      this.ghost = null;
      return;
    }
    const u = this.layout.unit;
    const p = this.layout.pos[g.tile];
    m.ghost.lineStyle(3, 0xbfe6ff, 1).strokeCircle(m.x + p.x * m.s, m.y + p.y * m.s, 7);
    const { x, y } = p;
    if (!this.ghost) {
      // 푸른 빛 윤곽(사방으로 조금씩 어긋난 단색 그림) 위에 옅은 본래 모습
      const pale = (dx: number, dy: number, glow: boolean) =>
        (this.figure(g.who, dx, dy, u * 1.3, 0xbfe6ff) as (GameObjects.Image | GameObjects.Arc)[]).map((o) => {
          if (o instanceof GameObjects.Image) glow ? o.setTintFill(0x8fd4ff) : o.setTint(0xcfeaff);
          return o.setAlpha(glow ? 0.4 : 0.55);
        });
      const body = [...[[-3, 0], [3, 0], [0, -3], [0, 3]].flatMap(([dx, dy]) => pale(dx, dy, true)), ...pale(0, 0, false)];
      const label = text(this.scene, 0, -u * 1.24, '', 15, '#dff3ff', { fontStyle: 'bold', backgroundColor: '#123047cc', padding: { x: 5, y: 1 } }).setOrigin(0.5, 1);
      const foot = this.scene.add.ellipse(0, 0, u * 0.62, u * 0.62 * this.layout.squash, 0x8fd4ff, 0.35).setStrokeStyle(3, 0xcfeaff, 0.95);
      const c = this.scene.add.container(x, y, [foot, ...body, label]).setAlpha(0);
      this.ghostLayer.add(c);
      this.scene.tweens.add({ targets: c, alpha: 1, duration: 300 });
      this.ghost = { c, label, tile: g.tile };
    } else if (this.ghost.tile !== g.tile) {
      this.ghost.tile = g.tile;
      this.scene.tweens.killTweensOf(this.ghost.c);
      this.ghost.c.setAlpha(1);
      if (calm()) this.ghost.c.setPosition(x, y);
      else this.scene.tweens.add({ targets: this.ghost.c, x, y, duration: 600, ease: 'Sine.easeInOut' });
    }
    this.ghost.label.setText(g.label);
  }

  private drawUnits(s: GameState): void {
    for (const t of this.tokens.values()) t.c.destroy();
    this.tokens.clear();
    const byTile = new Map<TileId, UnitState[]>();
    for (const u of s.units) byTile.set(u.tile, [...(byTile.get(u.tile) ?? []), u]);
    // 지금 차례인 플레이어의 유닛이 맨 앞 줄에 서게 (뒤 줄부터 채우므로 마지막에)
    const current = s.order[s.turn.index];
    const turnPos = (owner: number) => (owner === current ? s.order.length : s.order.indexOf(owner));
    for (const [tile, units] of byTile) {
      units.sort((a, b) => turnPos(a.owner) - turnPos(b.owner) || a.id.localeCompare(b.id));
      const spots = this.clusterSpots(tile, units);
      units.forEach((u, i) => {
        const c = this.makeUnit(u).setPosition(spots[i].x, spots[i].y);
        this.pieceLayer.add(c);
        const tok: Token = { c, tile, phase: (this.tokens.size * 1.7) % (Math.PI * 2) };
        this.tokens.set(u.id, tok);
        this.applyRing(u.id, tok);
        c.setVisible(!this.hidden.has(u.id));
      });
    }
    this.pieceLayer.sort('y');
  }

  /**
   * 한 발판에 유닛이 여럿이면 크기는 그대로 두고 둘레로 퍼져 섬 (원작처럼 말이 작아지지 않게, 조금 겹쳐도 됨).
   * units 순서(뒤 줄 → 앞 줄)대로 자리를 돌려줌. 유닛마다 같은 폭을 잡아 한 줄이 2.8칸을 넘지 않게 나누고,
   * 줄마다 조금 엇갈려 뒤 줄 얼굴이 앞 줄 사이로 보이게. 여러 줄이면 앞(아래)쪽으로 조금 내려 섬
   */
  private clusterSpots(tile: TileId, units: readonly UnitState[]): { x: number; y: number }[] {
    const p = this.layout.pos[tile];
    const n = units.length;
    if (n === 1) return [p];
    const u = this.layout.unit;
    // 유닛 하나가 차지하는 폭 (칸 단위, 옆과 10% 겹침): 판에는 대표 하나만 서므로 모두 0.6
    const widths = units.map(() => 0.6 * 0.9);
    const rows = Math.max(1, Math.ceil(widths.reduce((a, b) => a + b, 0) / 2.8));
    // 남는 유닛은 뒤 줄부터 (앞 줄이 덜 붐비게)
    const counts = Array.from({ length: rows }, (_, r) => Math.floor(n / rows) + (r < n % rows ? 1 : 0));
    const out: { x: number; y: number }[] = [];
    let k = 0;
    counts.forEach((c, r) => {
      const row = widths.slice(k, k + c);
      k += c;
      const gy = (r - (rows - 1) / 2) * 0.9 + (rows - 1) * 0.15;
      const shift = rows > 1 ? (r % 2 === 0 ? -0.12 : 0.12) : 0;
      let x = -row.reduce((a, b) => a + b, 0) / 2 + shift;
      for (const w of row) {
        out.push({ x: p.x + (x + w / 2) * u, y: p.y + gy * u * this.layout.squash });
        x += w;
      }
    });
    return out;
  }

  /**
   * 유닛 하나: 플레이어 색 받침 + 대표(공격 자리) 체스맨 하나만 서 있음 (사용자 결정 2026-12-17 「메인 캐릭터만」).
   * 팀원은 발밑 「+n」으로만 알리고, 전투·유닛 정보 창에는 그대로 나옴. 몇 팀이 모여도 같은 크기
   */
  private makeUnit(u: UnitState): GameObjects.Container {
    const unit = this.layout.unit;
    const color = playerColor(u.owner);
    const parts: GameObjects.GameObject[] = [];
    parts.push(this.scene.add.ellipse(0, 0, unit * 0.62, unit * 0.62 * this.layout.squash, color, 0.95).setStrokeStyle(2, COLOR.outline));
    const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
    if (lead) {
      const body = this.figure(lead.chessman, 0, 0, unit * 1.3, color);
      for (const o of body) if (o instanceof GameObjects.Image) o.setFlipX(this.facing.get(u.id) ?? false);
      if (u.owner === this.shade) for (const o of body) if (o instanceof GameObjects.Image) o.setTint(SHADE);
      parts.push(...body);
    }
    if (u.members.length > 1) {
      parts.push(text(this.scene, unit * 0.24, unit * 0.04, `+${u.members.length - 1}`, 14, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120acc', padding: { x: 3, y: 0 } }).setOrigin(0, 0.5));
    }
    // 자리 무늬: 「+n」의 맞은편, 받침 왼쪽 앞
    const mark = this.scene.add.graphics();
    drawSeatShape(mark, playerSeat(u.owner), -unit * 0.27, unit * 0.06, unit * 0.075, 0xffffff);
    parts.push(mark);
    if (u.jail > 0) {
      parts.push(text(this.scene, 0, unit * 0.22, `감옥 ${u.jail}`, 14, '#ffffff', { backgroundColor: '#5c5470', padding: { x: 3, y: 0 } }).setOrigin(0.5, 0));
    }
    return this.scene.add.container(0, 0, parts);
  }

  /** 서 있는 체스맨 하나 (말 그림 → 얼굴 동그라미 → 이름 글자) */
  private figure(id: string, x: number, y: number, h: number, color: number): GameObjects.GameObject[] {
    const key = assetId.piece(id);
    if (this.scene.textures.exists(key)) {
      const img = this.scene.add.image(x, y + 2, key).setOrigin(0.5, 0.92).setData('chessman', id);
      img.setScale(h / img.height);
      return [img];
    }
    const r = h * 0.26;
    const face = faceTexture(this.scene, id);
    const out: GameObjects.GameObject[] = [this.scene.add.circle(x, y - h * 0.42, r + 3, color).setStrokeStyle(2, COLOR.outline)];
    if (face) out.push(this.scene.add.image(x, y - h * 0.42, face).setDisplaySize(r * 2, r * 2));
    else out.push(text(this.scene, x, y - h * 0.42, personalName(chessman(id).name).slice(0, 1), Math.round(r), '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    return out;
  }

  // ─── 움직임 ───────────────────────────────────────

  /** 말 하나를 칸까지 한 칸씩 뛰어가게 함 (카메라가 따라감). 관문처럼 먼 곳은 사라졌다 나타남 */
  async moveUnit(unitId: string, to: TileId, before: GameState, after: GameState, speed: number): Promise<void> {
    const tok = this.tokens.get(unitId);
    if (!tok || tok.tile === to) return;
    const path = this.findPath(unitId, tok.tile, to, before, after);
    this.pieceLayer.bringToTop(tok.c);
    this.follow = tok.c;
    this.drag.moved = false;
    const u = this.layout.unit;
    const body = tok.c.list.filter((o): o is GameObjects.Image => o instanceof GameObjects.Image && !!o.getData('chessman'));
    let step = 0;
    for (const [i, id] of path.entries()) {
      const p = this.layout.pos[id];
      const [x0, y0] = [tok.c.x, tok.c.y];
      if (Math.hypot(x0 - p.x, y0 - p.y) > u * 2.2) {
        await this.tween({ targets: tok.c, alpha: 0, scaleY: 1.4, duration: 160 / speed });
        tok.c.setPosition(p.x, p.y);
        await this.tween({ targets: tok.c, alpha: 1, scaleY: 1, duration: 200 / speed, delay: 260 / speed });
        continue;
      }
      // 가는 쪽을 보고, 동작 그림이 있으면 달리다가 마지막 칸에는 크게 뛰어오름
      const last = i === path.length - 1;
      if (Math.abs(p.x - x0) > 4) this.facing.set(unitId, p.x > x0);
      for (const o of body) this.pose(o, last && path.length > 1 ? 'jump' : 'run').setFlipX(this.facing.get(unitId) ?? false);
      const hop = u * (last ? 0.62 : 0.36);
      const shadow = this.scene.add.ellipse(x0, y0, u * 0.6, u * 0.6 * this.layout.squash, 0x000000, 0.3);
      this.pieceLayer.addAt(shadow, Math.max(0, this.pieceLayer.getIndex(tok.c)));
      await new Promise<void>((resolve) =>
        this.scene.tweens.addCounter({
          from: 0,
          to: 1,
          duration: (last ? 270 : 190) / speed,
          onUpdate: (tw) => {
            const k = tw.getValue() ?? 0;
            const up = Math.sin(Math.PI * k);
            tok.c.setPosition(x0 + (p.x - x0) * k, y0 + (p.y - y0) * k - up * hop).setScale(1 - 0.07 * up, 1 + 0.1 * up);
            shadow.setPosition(x0 + (p.x - x0) * k, y0 + (p.y - y0) * k).setScale(1 - 0.35 * up);
          },
          onComplete: () => resolve(),
        }),
      );
      shadow.destroy();
      tok.c.setPosition(p.x, p.y);
      sfx.step(this.scene, step++, last);
      this.stepGlow(p.x, p.y);
      // 내려앉으며 납작해졌다 돌아옴. 마지막 칸은 묵직하게: 흙먼지 고리와 떨림
      tok.c.setScale(last ? 1.24 : 1.12, last ? 0.76 : 0.88);
      this.scene.tweens.add({ targets: tok.c, scaleX: 1, scaleY: 1, duration: (last ? 240 : 110) / speed, ease: 'Back.easeOut' });
      if (last) {
        for (const o of body) this.pose(o, null);
        this.landDust(p.x, p.y);
        haptics.buzz(22);
      }
      this.pieceLayer.sort('y');
      this.pieceLayer.bringToTop(tok.c);
      if (last) await this.pause(170 / speed);
    }
    tok.tile = to;
    this.follow = null;
    this.camTarget = { x: tok.c.x, y: tok.c.y - u * 0.4 };
  }

  /** 말 그림을 동작 그림으로 (null = 서 있는 그림). 아직 받지 못했으면 그대로 */
  private pose(o: GameObjects.Image, name: 'run' | 'jump' | null): GameObjects.Image {
    const id = o.getData('chessman') as string;
    const key = name ? `chessman-pose-${id}-${name}` : assetId.piece(id);
    return this.scene.textures.exists(key) ? dress(o, key) : o;
  }

  /** 마지막 칸에 내려앉을 때 퍼지는 고리와 흙먼지 */
  private landDust(x: number, y: number): void {
    if (calm()) return;
    const u = this.layout.unit;
    const ring = this.scene.add.ellipse(x, y, u, u * this.layout.squash).setStrokeStyle(5, 0xfff1c2, 0.95).setScale(0.5);
    this.tileLayer.add(ring);
    this.scene.tweens.add({ targets: ring, scale: 1.7, alpha: 0, duration: 380, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const puff = this.scene.add.ellipse(x + Math.cos(a) * u * 0.3, y + Math.sin(a) * u * 0.18, u * 0.24, u * 0.17, 0xe6d5b0, 0.85);
      this.tileLayer.add(puff);
      this.scene.tweens.add({ targets: puff, x: x + Math.cos(a) * u * 0.78, y: y + Math.sin(a) * u * 0.42 - u * 0.1, scale: 1.7, alpha: 0, duration: 360 + (i % 3) * 60, ease: 'Quad.easeOut', onComplete: () => puff.destroy() });
    }
  }

  private findPath(unitId: string, from: TileId, to: TileId, before: GameState, after: GameState): TileId[] {
    const fwd = after.units.find((u) => u.id === unitId)?.trail ?? [];
    const j = fwd.lastIndexOf(to);
    const i = j > 0 ? fwd.lastIndexOf(from, j - 1) : -1;
    if (i >= 0 && j - i <= 20) return fwd.slice(i + 1, j + 1);
    const back = before.units.find((u) => u.id === unitId)?.trail ?? [];
    const bi = back.lastIndexOf(from);
    const bj = bi > 0 ? back.lastIndexOf(to, bi - 1) : -1;
    if (bj >= 0 && bi - bj <= 20) return back.slice(bj, bi).reverse();
    return [to];
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((resolve) => this.scene.tweens.add({ ...config, onComplete: () => resolve() }));
  }

  /**
   * 이동 주사위: 움직일 말 옆 땅 위에 주사위(4면체·6면체)가 1로 놓였다가 그 자리에서 굴러 멈춤.
   * 원작처럼 칸 수 글자는 따로 띄우지 않음 (주사위 눈과 아래 한 줄로 알 수 있음).
   * 끝나면 주사위는 천천히 사라지고(기다리지 않음) 말이 움직이기 시작 (docs/reference-analysis.md 2-2절)
   */
  async rollMoveDice(unitId: string, dice: number[], sides: number, speed: number, skin?: DiceSkin): Promise<void> {
    const tok = this.tokens.get(unitId);
    if (!tok || dice.length === 0) return;
    const u = this.layout.unit;
    const S = u * 0.7;
    const gap = S * 1.22;
    const x0 = tok.c.x + u * 0.5 + S / 2;
    const y0 = tok.c.y - S * 0.2;
    const views = dice.map((_, i) => {
      const d = new DieView(this.scene, x0 + i * gap, y0 + (i % 2) * S * 0.3, S, sides, skin).setScale(0);
      this.stageLayer.add(d);
      this.scene.tweens.add({ targets: d, scale: 1, duration: 160 / speed, delay: (i * 60) / speed, ease: 'Back.easeOut' });
      return d;
    });
    await this.pause(240 / speed);
    await Promise.all(views.map((d, i) => this.pause((i * 90) / speed).then(() => d.tumble(dice[i], 680 / speed, S * 1.25, i === 0, { pitch: i * 2 }))));
    haptics.buzz(18);
    await this.pause(420 / speed);
    this.scene.tweens.add({ targets: views, alpha: 0, duration: 380 / speed, delay: 300 / speed, onComplete: () => views.forEach((p) => p.destroy()) });
  }

  private pause(ms: number): Promise<void> {
    return new Promise((r) => this.scene.time.delayedCall(ms, r));
  }

  /**
   * 게임 끝: 첫 등불 탑(도착 칸)에 이긴 쪽 깃발이 위에서 내려와 꽂힘 (기획서 18절 연출 「게임 끝」).
   * 깃발은 판에 남음. 카메라가 도착 칸을 비춤.
   */
  async plantFlag(tile: TileId, color: number, label: string): Promise<void> {
    const p = this.layout.pos[tile];
    if (!p) return;
    const u = this.layout.unit;
    const wait = (ms: number) => new Promise<void>((r) => this.scene.time.delayedCall(ms, () => r()));
    this.focusWorld(p.x, p.y - u * 0.9);
    const poleH = u * 1.5;
    const fw = u * 0.62;
    const pole = this.scene.add.rectangle(0, 0, Math.max(4, u * 0.05), poleH, 0x6b4a22).setOrigin(0.5, 1).setStrokeStyle(1, 0x2a1a0a);
    const knob = this.scene.add.circle(0, -poleH, u * 0.05, 0xf2c14e);
    const flag = bannerChip(this.scene, u * 0.03, -poleH + u * 0.04, fw, u * 0.78, color, true);
    const name = text(this.scene, u * 0.03 + fw / 2, -poleH + u * 0.2, label, 17, '#ffffff', { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 4 }).setOrigin(0.5, 0);
    if (name.width > fw - 6) name.setScale((fw - 6) / name.width);
    const c = this.scene.add.container(p.x, p.y - u * 6, [pole, flag, knob, name]).setAlpha(0);
    // 말 레이어는 다시 그려질 수 있어 판 맨 위에 따로 둠 (깃발은 판이 끝나도 남음)
    this.world.add(c);
    // 기다림은 시간으로만 (트윈 대상이 사라져도 멈추지 않게)
    await wait(350);
    this.scene.tweens.add({ targets: c, y: p.y - u * 0.05, alpha: 1, duration: 520, ease: 'Quad.easeIn' });
    await wait(530);
    c.setPosition(p.x, p.y - u * 0.05).setAlpha(1);
    sfx.stamp(this.scene);
    this.night.lightTower(p.x, p.y);
    // 꽂힐 때 불씨가 튐
    for (let i = 0; i < 8; i++) {
      const e = this.scene.add.image(p.x, p.y, 'fx-dot').setTint(0xffc860).setBlendMode('ADD').setDisplaySize(u * 0.16, u * 0.16);
      this.world.add(e);
      const ang = (Math.PI * 2 * i) / 8;
      this.scene.tweens.add({ targets: e, x: p.x + Math.cos(ang) * u * 0.7, y: p.y + Math.sin(ang) * u * 0.35 - u * 0.3, alpha: 0, duration: 600, ease: 'Quad.easeOut', onComplete: () => e.destroy() });
    }
    this.scene.tweens.add({ targets: c, scaleY: 0.92, duration: 80, yoyo: true });
    await wait(700);
  }

  /** 말이 내려앉은 발판에 등불이 켜졌다가 잦아듦 (기획서 18절 연출 「발판에 등불이 하나씩 켜짐」) */
  private stepGlow(x: number, y: number): void {
    const u = this.layout.unit;
    // 발판에 깔리는 따뜻한 빛 (강조 테두리를 지우는 fxLayer와 따로, 판 위 말 아래에)
    const glow = this.scene.add.image(x, y, 'fx-dot').setTint(0xffb648).setBlendMode('ADD').setAlpha(0);
    glow.setDisplaySize(u * 1.6, u * 0.95);
    const ember = this.scene.add.image(x, y - u * 0.05, 'fx-dot').setTint(0xfff1c2).setBlendMode('ADD').setAlpha(0);
    ember.setDisplaySize(u * 0.3, u * 0.3);
    this.tileLayer.add([glow, ember]);
    this.scene.tweens.add({ targets: glow, alpha: 1, duration: 80, yoyo: true, hold: 300, onComplete: () => glow.destroy() });
    this.scene.tweens.add({ targets: ember, alpha: 1, y: ember.y - u * 0.35, duration: 520, ease: 'Sine.easeOut', onComplete: () => ember.destroy() });
    this.scene.tweens.add({ targets: ember, alpha: 0, delay: 260, duration: 260 });
  }

  // ─── 강조 ─────────────────────────────────────────

  highlight(tiles: TileId[]): void {
    this.highlightTween?.remove();
    this.highlightTween = null;
    this.fxLayer.removeAll(true);
    if (tiles.length === 0) return;
    const g = this.scene.add.graphics();
    const u = this.layout.unit;
    for (const id of tiles) {
      const p = this.layout.pos[id];
      g.lineStyle(5, COLOR.goldN, 1).strokePoints(this.hexPoints(p.x, p.y, u * 0.56), true);
    }
    this.fxLayer.add(g);
    this.highlightTween = this.scene.tweens.add({ targets: g, alpha: 0.3, duration: 520, yoyo: true, repeat: -1 });
  }

  /** 닿는 칸 [제안 2026-12-28]: 멈출 수 있는 칸마다 확률 (파랑). pick이면 눌러서 고르는 칸 (금빛). 빈 목록이면 지움 */
  showReach(tiles: readonly { tile: TileId; label: string; chance: number }[], tone: 'reach' | 'pick' | 'foe' = 'reach'): void {
    const [fill, dark, line, edge] = {
      reach: [0x36c3ff, 0x0b3550, 0x8fe3ff, 0xbdf0ff],
      pick: [0xffc21f, 0x4a2b08, 0xffdf6b, 0xffe9a8],
      foe: [0xff4a3d, 0x4d0f0b, 0xff9c8f, 0xffd0c8],
    }[tone];
    this.reachLayer.removeAll(true);
    const u = this.layout.unit;
    const g = this.reachPads.clear();
    for (const t of tiles) {
      const p = this.layout.pos[t.tile];
      // 자주 멈추는 칸일수록 진하게
      g.fillStyle(fill, 0.08 + 0.3 * Math.min(1, t.chance * 2)).fillPoints(this.hexPoints(p.x, p.y, u * 0.56), true);
      g.lineStyle(7, dark, 0.9).strokePoints(this.hexPoints(p.x, p.y, u * 0.55), true);
      g.lineStyle(4, line, 1).strokePoints(this.hexPoints(p.x, p.y, u * 0.55), true);
      const label = text(this.scene, 0, 0, t.label, 21, '#ffffff', { fontStyle: '900' }).setOrigin(0.5);
      const [w, h] = [label.width + 14, label.height + 4];
      const plate = this.scene.add.graphics();
      plate.fillStyle(dark, 0.94).fillRoundedRect(-w / 2, -h / 2, w, h, 9);
      plate.lineStyle(2, edge, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 9);
      this.reachLayer.add(this.scene.add.container(p.x, p.y + u * this.layout.squash * 0.3, [plate, label]));
    }
    this.sizeReach();
  }

  /** 확률 글은 배율이 바뀌어도 화면에서 같은 크기 (아주 멀리 보면 칸끼리 겹치지 않게 조금 작게) */
  private sizeReach(): void {
    const k = Math.min(1, 0.55 + this.zoom * 0.45) / this.zoom;
    for (const o of this.reachLayer.list) if (o instanceof GameObjects.Container) o.setScale(k);
  }

  /** 관문 칸이면 도착 칸 id */
  warpOf(id: TileId): TileId | undefined {
    return tileDef(this.map, id).warpTo;
  }
}
