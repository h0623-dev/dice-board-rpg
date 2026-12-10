import { GameObjects, Scene } from 'phaser';
import { TILE_NAMES, chessman, keeper as keeperDef, kindAt, type GameState, type MapDef, type TileId, type UnitState } from '../../rules';
import { assetId } from '../assets';
import { bestLayout, type BoardLayout, type Rect } from '../layout';
import { faceTexture } from '../portrait';
import { COLOR, PLAYER_COLORS, TILE_STYLE, hex, personalName, text } from '../theme';

const GATE_LINE: Record<string, number> = { 'gate-green': 0x52b788, 'gate-yellow': 0xf9c74f, 'gate-blue': 0x4361ee };

interface Token {
  c: GameObjects.Container;
  tile: TileId;
}

/** 필드 판: 맵 배경, 길, 발판, 말(유닛), 수문장, 폭탄 */
export class BoardView {
  readonly layout: BoardLayout;
  onTileClick: ((id: TileId) => void) | null = null;
  onTileHover: ((id: TileId | null, x: number, y: number) => void) | null = null;

  private tileLayer: GameObjects.Container;
  private markLayer: GameObjects.Container;
  private pieceLayer: GameObjects.Container;
  private highlightTween: Phaser.Tweens.Tween | null = null;
  private tokens = new Map<string, Token>();
  private lastTiles = '';

  constructor(
    private scene: Scene,
    private map: MapDef,
    readonly area: Rect,
  ) {
    // 아래쪽 한 줄 알림 띠(40px)는 비워 둠
    this.layout = bestLayout(map, { ...area, h: area.h - 40 });
    this.drawBackground();
    this.drawPaths();
    this.tileLayer = scene.add.container();
    this.markLayer = scene.add.container();
    this.pieceLayer = scene.add.container();
    this.drawHitZones();
  }

  pos(id: TileId): { x: number; y: number } {
    return this.layout.pos[id];
  }

  // ─── 고정 요소 ─────────────────────────────────────

  private drawBackground(): void {
    const { x, y, w, h } = this.area;
    const key = assetId.map(this.map.id);
    if (this.scene.textures.exists(key)) {
      // 맵 배경 그림을 영역에 꽉 차게 (가운데 기준으로 잘라냄)
      const img = this.scene.add.image(x + w / 2, y + h / 2, key);
      const scale = Math.max(w / img.width, h / img.height);
      const [cw, ch] = [w / scale, h / scale];
      img.setCrop((img.width - cw) / 2, (img.height - ch) / 2, cw, ch).setScale(scale);
    } else {
      this.scene.add.rectangle(x, y, w, h, 0x2b4536).setOrigin(0);
      text(this.scene, x + w - 10, y + 8, '맵 배경 그림 대기 중 (map-bg)', 14, '#6f8f7a').setOrigin(1, 0);
    }
    this.scene.add.rectangle(x, y, w, h).setOrigin(0).setStrokeStyle(2, COLOR.line);
  }

  private drawPaths(): void {
    const g = this.scene.add.graphics();
    // 관문 이동선 (흐리게)
    for (const t of this.map.tiles) {
      if (!t.warpTo) continue;
      const [a, b] = [this.pos(t.id), this.pos(t.warpTo)];
      g.lineStyle(2, GATE_LINE[t.kind] ?? 0xffffff, 0.45).lineBetween(a.x, a.y, b.x, b.y);
    }
    // 길
    g.lineStyle(Math.max(6, this.layout.tile * 0.22), 0xe8dcc0, 0.85);
    for (const t of this.map.tiles) {
      for (const n of t.next) {
        const [a, b] = [this.pos(t.id), this.pos(n)];
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
  }

  private drawHitZones(): void {
    const size = this.layout.tile;
    for (const t of this.map.tiles) {
      const p = this.pos(t.id);
      const zone = this.scene.add.zone(p.x, p.y, size, size).setInteractive({ useHandCursor: false });
      zone.on('pointerover', () => this.onTileHover?.(t.id, p.x, p.y));
      zone.on('pointerout', () => this.onTileHover?.(null, 0, 0));
      zone.on('pointerdown', () => this.onTileClick?.(t.id));
    }
  }

  // ─── 상태 반영 ─────────────────────────────────────

  /** 칸 종류(저주 인장 등), 수문장, 폭탄, 말을 상태에 맞게 다시 그림 */
  sync(s: GameState): void {
    this.drawTiles(s);
    this.drawMarks(s);
    this.drawUnits(s);
  }

  private drawTiles(s: GameState): void {
    const sig = JSON.stringify(s.overrides);
    if (sig === this.lastTiles && this.tileLayer.length > 0) return;
    this.lastTiles = sig;
    this.tileLayer.removeAll(true);
    const size = this.layout.tile;
    const g = this.scene.add.graphics();
    this.tileLayer.add(g);
    for (const t of this.map.tiles) {
      const kind = kindAt(s, t.id);
      const style = TILE_STYLE[kind];
      const p = this.pos(t.id);
      g.fillStyle(0x0e141d, 0.55).fillRoundedRect(p.x - size / 2 + 2, p.y - size / 2 + 3, size, size, 6);
      g.fillStyle(style.color, 1).fillRoundedRect(p.x - size / 2, p.y - size / 2, size, size, 6);
      g.lineStyle(2, 0x3a2414, 1).strokeRoundedRect(p.x - size / 2, p.y - size / 2, size, size, 6);
      const icon = assetId.tile(kind);
      if (this.scene.textures.exists(icon)) {
        const img = this.scene.add.image(p.x, p.y, icon).setDisplaySize(size * 0.8, size * 0.8);
        if (kind === 'gate-yellow' || kind === 'gate-blue') img.setTint(style.color);
        this.tileLayer.add(img);
      } else if (style.label) {
        const fontSize = Math.round(size * (style.label.length >= 3 ? 0.26 : 0.34));
        this.tileLayer.add(text(this.scene, p.x, p.y, style.label, fontSize, style.light ? '#2a1d10' : '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      }
    }
  }

  private drawMarks(s: GameState): void {
    this.markLayer.removeAll(true);
    const size = this.layout.tile;
    for (const b of s.bombs) {
      const p = this.pos(b);
      this.markLayer.add(this.scene.add.circle(p.x + size * 0.32, p.y - size * 0.32, 8, 0x111111).setStrokeStyle(2, 0xff5a36));
      this.markLayer.add(text(this.scene, p.x + size * 0.32, p.y - size * 0.32, '폭', 13, '#ffffff').setOrigin(0.5));
    }
    for (const k of s.keepers) {
      const def = keeperDef(k.keeper);
      const p = this.pos(k.tile);
      const key = assetId.keeper(k.keeper);
      if (this.scene.textures.exists(key)) {
        const img = this.scene.add.image(p.x, p.y + size * 0.3, key).setOrigin(0.5, 0.92);
        img.setScale((size * 1.9) / img.height);
        this.markLayer.add(img);
      } else {
        const r = size * 0.46;
        this.markLayer.add(this.scene.add.polygon(p.x, p.y - size * 0.15, [0, -r, r, 0, 0, r, -r, 0], 0x8d0801).setStrokeStyle(2, 0x2a0a06));
        this.markLayer.add(text(this.scene, p.x, p.y - size * 0.15, def.name.slice(0, 1), Math.round(size * 0.36), '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      }
      this.markLayer.add(text(this.scene, p.x, p.y + size * 0.62, `방${def.defense}`, 14, '#ffd6d6', { backgroundColor: '#3a0a06', padding: { x: 2, y: 0 } }).setOrigin(0.5, 0));
    }
  }

  private drawUnits(s: GameState): void {
    for (const t of this.tokens.values()) t.c.destroy();
    this.tokens.clear();
    const byTile = new Map<TileId, UnitState[]>();
    for (const u of s.units) byTile.set(u.tile, [...(byTile.get(u.tile) ?? []), u]);
    for (const [tile, units] of byTile) {
      units.forEach((u, i) => {
        const p = this.stackPos(tile, i, units.length);
        const c = this.makeToken(u).setPosition(p.x, p.y);
        this.pieceLayer.add(c);
        this.tokens.set(u.id, { c, tile });
      });
    }
    this.pieceLayer.sort('y');
  }

  /** 한 칸에 여럿이면 한 줄에 4개까지, 넘으면 두 줄로 겹쳐 놓음 (출발 칸 등) */
  private stackPos(tile: TileId, i: number, n: number): { x: number; y: number } {
    const p = this.pos(tile);
    const perRow = Math.min(n, 4);
    const rows = Math.ceil(n / perRow);
    const [row, col] = [Math.floor(i / perRow), i % perRow];
    const inRow = Math.min(perRow, n - row * perRow);
    const spread = this.layout.tile * (n > 2 ? 0.34 : 0.42);
    return { x: p.x + (col - (inRow - 1) / 2) * spread, y: p.y + (row - (rows - 1) / 2) * this.layout.tile * 0.42 };
  }

  private makeToken(u: UnitState): GameObjects.Container {
    const size = this.layout.tile;
    const color = PLAYER_COLORS[u.owner % PLAYER_COLORS.length];
    const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
    const parts: GameObjects.GameObject[] = [];
    const key = assetId.piece(lead.chessman);
    const face = this.scene.textures.exists(key) ? null : faceTexture(this.scene, lead.chessman);
    const r = size * (face ? 0.46 : 0.4);
    const standing = this.scene.textures.exists(key);
    // 인원 숫자: 서 있는 말이면 받침 오른쪽(몸을 가리지 않게), 동그라미 말이면 오른쪽 위
    const badge = standing ? { x: size * 0.48, y: size * 0.1 } : { x: r * 0.85, y: -r * 0.85 };
    if (standing) {
      parts.push(this.scene.add.ellipse(0, size * 0.12, size * 0.8, size * 0.3, color).setStrokeStyle(2, COLOR.outline));
      const img = this.scene.add.image(0, size * 0.14, key).setOrigin(0.5, 0.92);
      img.setScale((size * 1.75) / img.height);
      parts.push(img);
    } else if (face) {
      // 말 그림이 아직 없으면 카드 일러스트 얼굴을 둥글게
      parts.push(this.scene.add.circle(0, 0, r + 3, color).setStrokeStyle(2, COLOR.outline));
      parts.push(this.scene.add.image(0, 0, face).setDisplaySize(r * 2, r * 2));
    } else {
      parts.push(this.scene.add.circle(0, 0, r, color).setStrokeStyle(2, COLOR.outline));
      parts.push(text(this.scene, 0, 0, personalName(chessman(lead.chessman).name).slice(0, 1), Math.round(size * 0.38), '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    }
    if (u.members.length > 1) {
      parts.push(this.scene.add.circle(badge.x, badge.y, 11, COLOR.outline).setStrokeStyle(1, color));
      parts.push(text(this.scene, badge.x, badge.y, String(u.members.length), 15, hex(color), { fontStyle: 'bold' }).setOrigin(0.5));
    }
    if (u.jail > 0) {
      parts.push(text(this.scene, 0, r + 2, `감옥 ${u.jail}`, 13, '#ffffff', { backgroundColor: '#5c5470', padding: { x: 2, y: 0 } }).setOrigin(0.5, 0));
    }
    return this.scene.add.container(0, 0, parts);
  }

  // ─── 움직임 ───────────────────────────────────────

  /** 말 하나를 칸까지 걸어가게 함. 지나온 길(trail)을 따라가고, 못 찾으면 바로 이동 */
  async moveUnit(unitId: string, to: TileId, before: GameState, after: GameState, speed: number): Promise<void> {
    const tok = this.tokens.get(unitId);
    if (!tok || tok.tile === to) return;
    const path = this.findPath(unitId, tok.tile, to, before, after);
    this.pieceLayer.bringToTop(tok.c);
    for (const id of path) {
      const p = this.pos(id);
      const prev = tok.c;
      const far = Math.hypot(prev.x - p.x, prev.y - p.y) > this.layout.tile * 3;
      await this.tween({ targets: tok.c, x: p.x, y: p.y, duration: (far ? 360 : 120) / speed, ease: far ? 'Sine.easeInOut' : 'Linear' });
    }
    tok.tile = to;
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

  // ─── 강조 ─────────────────────────────────────────

  highlight(tiles: TileId[]): void {
    this.highlightTween?.remove();
    this.highlightTween = null;
    const old = this.scene.children.getByName('board-highlight');
    old?.destroy();
    if (tiles.length === 0) return;
    const g = this.scene.add.graphics().setName('board-highlight');
    const size = this.layout.tile;
    for (const id of tiles) {
      const p = this.pos(id);
      g.lineStyle(4, COLOR.goldN, 1).strokeRoundedRect(p.x - size / 2 - 5, p.y - size / 2 - 5, size + 10, size + 10, 9);
    }
    this.highlightTween = this.scene.tweens.add({ targets: g, alpha: 0.3, duration: 520, yoyo: true, repeat: -1 });
  }

  tileName(s: GameState, id: TileId): string {
    return `${id} ${TILE_NAMES[kindAt(s, id)]}`;
  }
}
