import type { GameObjects, Scene } from 'phaser';
import { TILE_HELP, TILE_NAMES, chessman, type TileKind } from '../rules';
import { assetId } from './assets';
import { COLOR, STAT_NAMES, TILE_STYLE, fitText, mix, onPress, text } from './theme';
import { openWindow, type GameWindow } from './window';

/** 판의 칸을 그대로 줄여 놓은 육각 발판 그림. 가운데가 x·y */
export function tilePad(scene: Scene, kind: TileKind, x: number, y: number, r: number): GameObjects.Container {
  const color = TILE_STYLE[kind].color;
  const ring = (k: number, dy = 0) => [0, 60, 120, 180, 240, 300].map((d) => ({ x: k * r * Math.cos((d * Math.PI) / 180), y: dy + k * r * 0.72 * Math.sin((d * Math.PI) / 180) }));
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.35).fillPoints(ring(1.04, 9) as never, true);
  g.fillStyle(mix(color, 0x000000, 0.5), 1).fillPoints(ring(1, 6) as never, true);
  g.fillStyle(color, 1).fillPoints(ring(1) as never, true);
  g.lineStyle(2, 0xffffff, 0.3).strokePoints(ring(0.82) as never, true);
  g.lineStyle(2, 0x2a1d10, 1).strokePoints(ring(1) as never, true);
  const c = scene.add.container(x, y, [g]);
  const key = assetId.tile(kind);
  if (scene.textures.exists(key)) {
    const img = scene.add.image(0, -1, key).setDisplaySize(r * 1.45, r * 1.2);
    if (kind.startsWith('gate-')) img.setTint(color);
    c.add(img);
    if (kind === 'dash3' || kind === 'dash4') c.add(text(scene, r * 0.5, r * 0.24, TILE_STYLE[kind].label, 18, '#ffffff', { fontStyle: 'bold', stroke: '#1d3b12', strokeThickness: 4 }).setOrigin(0.5));
  } else c.add(text(scene, 0, 0, TILE_STYLE[kind].label, 17, TILE_STYLE[kind].light ? '#2a1d10' : '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
  return c;
}

/** 이 맵의 칸 안내 [제안]: 지금 판에 있는 칸마다 그림·개수·효과. 줄을 누르면 판에서 그 칸들이 빛남 */
export function tilePanel(scene: Scene, mapName: string, rows: readonly { kind: TileKind; count: number }[], find: (kind: TileKind) => void): GameWindow {
  const win: GameWindow = openWindow(scene, {
    title: '이 맵의 칸',
    note: `${mapName} · 누르면 판에서 어디인지 보여 줘요`,
    build: (put, w) => {
      let y = 4;
      rows.forEach((r, i) => {
        const help = text(scene, 104, y + 42, TILE_HELP[r.kind], 18, COLOR.ink, { wordWrap: { width: w - 116, useAdvancedWrap: true }, lineSpacing: 4 });
        const h = Math.max(84, 54 + help.height);
        const bg = scene.add.rectangle(0, y, w, h, 0x000000, i % 2 ? 0.16 : 0.3).setOrigin(0).setInteractive({ useHandCursor: true });
        onPress(bg, () => {
          win.close();
          find(r.kind);
        });
        put([bg, tilePad(scene, r.kind, 50, y + h / 2 - 2, 38), text(scene, 104, y + 24, TILE_NAMES[r.kind], 21, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), text(scene, w - 14, y + 24, `${r.count}칸`, 18, COLOR.muted).setOrigin(1, 0.5), help]);
        y += h + 6;
      });
      put(text(scene, w / 2, y + 6, '빈 칸은 효과가 없어요', 17, COLOR.muted).setOrigin(0.5, 0));
      return y + 36;
    },
  });
  return win;
}

/** 숫자를 크게 보여 주는 작은 네모 */
export function statBox(scene: Scene, x: number, y: number, w: number, h: number, label: string, value: string, tone: string = COLOR.ink): GameObjects.GameObject[] {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.42).fillRoundedRect(x, y, w, h, 12);
  g.lineStyle(1.5, COLOR.brass, 0.5).strokeRoundedRect(x, y, w, h, 12);
  return [g, text(scene, x + w / 2, y + h * 0.27, label, 17, COLOR.muted).setOrigin(0.5), fitText(text(scene, x + w / 2, y + h * 0.66, value, Math.round(h * 0.42), tone, { fontStyle: '900' }).setOrigin(0.5), w - 12)];
}

/** 어빌리티 준비 막대 */
export function gaugeBar(scene: Scene, x: number, y: number, w: number, h: number, percent: number): GameObjects.Graphics {
  const g = scene.add.graphics();
  const full = percent >= 100;
  g.fillStyle(0x000000, 0.6).fillRoundedRect(x, y, w, h, h / 2);
  if (percent > 0) g.fillStyle(full ? COLOR.goldN : 0x4fb3ff, 1).fillRoundedRect(x + 2, y + 2, Math.max(h - 4, ((w - 4) * Math.min(100, percent)) / 100), h - 4, (h - 4) / 2);
  return g;
}

/** 카드 그림의 윗부분(얼굴과 가슴)을 네모로 잘라 */
export function portraitCut(scene: Scene, id: string, x: number, y: number, w: number, h: number, edge: number): GameObjects.GameObject[] {
  const out: GameObjects.GameObject[] = [scene.add.rectangle(x - 3, y - 3, w + 6, h + 6, edge).setOrigin(0)];
  const key = assetId.card(id);
  if (scene.textures.exists(key)) {
    const img = scene.add.image(0, 0, key).setOrigin(0);
    const s = (w / img.width) * 1.35;
    const [cw, ch] = [w / s, h / s];
    const cx = (img.width - cw) / 2;
    const cy = img.height * 0.03;
    out.push(img.setCrop(cx, cy, cw, ch).setScale(s).setPosition(x - cx * s, y - cy * s));
  } else out.push(scene.add.rectangle(x, y, w, h, COLOR.panel).setOrigin(0), text(scene, x + w / 2, y + h / 2, chessman(id).name.slice(-1), Math.round(h * 0.4), '#ffffff', { fontStyle: '800' }).setOrigin(0.5));
  return out;
}

/** 능력치 넷을 한 줄로. 효과로 바뀐 값은 색으로 (오르면 초록, 내리면 빨강) */
export function statRow(scene: Scene, x: number, y: number, w: number, base: Record<keyof typeof STAT_NAMES, number>, now: Record<keyof typeof STAT_NAMES, number>): GameObjects.GameObject[] {
  const keys = Object.keys(STAT_NAMES) as (keyof typeof STAT_NAMES)[];
  const bw = (w - 8 * 3) / 4;
  return keys.flatMap((k, i) => {
    const cx = x + i * (bw + 8);
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.4).fillRoundedRect(cx, y, bw, 40, 9);
    const tone = now[k] > base[k] ? '#8fe388' : now[k] < base[k] ? '#ff8f7e' : '#ffffff';
    return [g, text(scene, cx + 12, y + 20, STAT_NAMES[k], 17, COLOR.muted).setOrigin(0, 0.5), text(scene, cx + bw - 12, y + 20, `${now[k]}`, 24, tone, { fontStyle: '900' }).setOrigin(1, 0.5)];
  });
}
