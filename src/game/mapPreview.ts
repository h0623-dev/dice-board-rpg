// 맵 미리보기 창 [제안 2026-12-17, 2026-12-31 맵 그림 위로]: 고른 맵의 그림 위에 길과 칸을 그대로 줄여 보여 주고, 수치를 아래에 적음
import type { GameObjects, Scene } from 'phaser';
import { isWeekMap, keeper, mapOverview, readMyMap, type MapDef } from '../rules';
import { assetId } from './assets';
import { coverImage } from './portrait';
import { statBox } from './fieldPanels';
import { coverFit, fitWorldToImage, worldLayout } from './layout';
import { COLOR, TILE_STYLE, fitText, text } from './theme';
import { openWindow } from './window';

/** 목록에 쓰는 작은 맵 그림: 네모를 꽉 채운 그림(길이 그려져 있음) 위에 효과가 있는 칸의 색점 */
export function mapThumb(scene: Scene, map: MapDef, x: number, y: number, w: number, h: number, edge: number = COLOR.brass): GameObjects.GameObject[] {
  const key = assetId.map(map.id);
  const back = scene.add.rectangle(x - 2, y - 2, w + 4, h + 4, edge).setOrigin(0);
  if (!scene.textures.exists(key)) return [back, scene.add.rectangle(x, y, w, h, 0x2e4a32).setOrigin(0)];
  const img = coverImage(scene, key, x, y, w, h, 0.5);
  const l = fitWorldToImage(worldLayout(map), img.width, img.height);
  const f = coverFit(l.width, l.height, img.width, img.height);
  const g = scene.add.graphics();
  for (const t of map.tiles) {
    if (t.kind === 'empty' || t.kind === 'deco') continue;
    const px = img.x + ((l.pos[t.id].x - f.x) / f.scale) * img.scaleX;
    const py = img.y + ((l.pos[t.id].y - f.y) / f.scale) * img.scaleY;
    const r = (t.kind === 'goal' || t.kind === 'start' ? 6 : 3.4) * Math.min(1, w / 260);
    if (px < x + r + 2 || px > x + w - r - 2 || py < y + r + 2 || py > y + h - r - 2) continue;
    g.fillStyle(0x1a1009, 1).fillCircle(px, py, r * 1.45).fillStyle(t.kind === 'goal' ? COLOR.goldN : TILE_STYLE[t.kind].color, 1).fillCircle(px, py, r);
  }
  return [back, img, g];
}

/** 맵 그림 위의 길과 칸. 왼쪽 위가 x·y, 너비 w에 맞추고 실제 높이를 돌려줌 */
function mapPicture(scene: Scene, map: MapDef, x: number, y: number, w: number): { items: GameObjects.GameObject[]; h: number } {
  const key = assetId.map(map.id);
  const pic = scene.textures.exists(key) ? scene.textures.get(key).getSourceImage() : null;
  const l = pic ? fitWorldToImage(worldLayout(map), pic.width, pic.height) : worldLayout(map);
  const s = w / l.width;
  const h = Math.round(l.height * s);
  const items: GameObjects.GameObject[] = [scene.add.rectangle(x - 3, y - 3, w + 6, h + 6, COLOR.brass).setOrigin(0)];
  if (pic) {
    const f = coverFit(l.width, l.height, pic.width, pic.height);
    const k = f.scale * s;
    items.push(scene.add.image(x + f.x * s, y + f.y * s, key).setOrigin(0).setScale(k).setCrop(-f.x / f.scale, -f.y / f.scale, l.width / f.scale, l.height / f.scale).setTint(0xb8b0a8));
  } else items.push(scene.add.rectangle(x, y, w, h, 0x2e4a32).setOrigin(0));
  const at = (id: string) => ({ x: x + l.pos[id].x * s, y: y + l.pos[id].y * s });
  const g = scene.add.graphics();
  items.push(g);
  for (const [width, color, alpha] of [[9, 0x1a1009, 0.7], [4, 0xfff1cf, 0.9]] as const) {
    g.lineStyle(width, color, alpha);
    for (const t of map.tiles) for (const n of t.next) {
      const [a, b] = [at(t.id), at(n)];
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }
  // 관문은 이어진 곳까지 옅은 선
  g.lineStyle(2.5, 0x7ff0e4, 0.7);
  for (const t of map.tiles) if (t.warpTo) {
    const [a, b] = [at(t.id), at(t.warpTo)];
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  const guarded = new Set(map.keepers.map((k) => k.tile));
  const dot = (id: string, r: number, color: number) => {
    const p = at(id);
    g.fillStyle(0x1a1009, 1).fillCircle(p.x, p.y, r + 2.5).fillStyle(color, 1).fillCircle(p.x, p.y, r);
  };
  const forks = map.tiles.filter((t) => t.next.length > 1);
  for (const t of map.tiles) dot(t.id, t.kind === 'empty' || t.kind === 'deco' ? 4 : 6, TILE_STYLE[t.kind].color);
  for (const t of forks) if (t.kind !== 'start') dot(t.id, 7, 0xffffff);
  for (const t of map.tiles) if (guarded.has(t.id)) dot(t.id, 9, 0xe0432f);
  for (const t of map.tiles) if (t.kind === 'start' || t.kind === 'goal') {
    dot(t.id, 11, t.kind === 'goal' ? COLOR.goldN : 0x5fb8ff);
    const p = at(t.id);
    // 이름표는 그림 밖으로 나가지 않게
    const tag = text(scene, p.x, p.y - 30, t.kind === 'goal' ? '도착' : '출발', 17, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120ae6', padding: { x: 8, y: 3 } }).setOrigin(0.5);
    tag.setPosition(Math.max(x + tag.width / 2 + 4, Math.min(x + w - tag.width / 2 - 4, p.x)), p.y - 30 < y + 18 ? p.y + 30 : p.y - 30);
    items.push(tag);
  }
  return { items, h };
}

/** 길 모양 + 출발·도착·갈림길·수문장·관문 표시 + 칸 수·수문장 이름·기본 등유. 바깥이나 닫기를 누르면 닫힘 */
export function mapPreview(scene: Scene, map: MapDef, mine?: string, act?: { label: string; run: () => void }): void {
  const st = mapOverview(map);
  const own = readMyMap(map.id);
  const week = own && isWeekMap(map.id, new Date());
  openWindow(scene, {
    title: map.name,
    depth: 1000,
    foot: act ? [act] : undefined,
    build: (put, w) => {
      const view = mapPicture(scene, map, 3, 3, w - 6);
      put(view.items);
      let y = view.h + 24;
      let x = 4;
      for (const [color, label] of [[0xffffff, '갈림길'], [0xe0432f, '수문장'], [0x7ff0e4, '관문이 잇는 길']] as [number, string][]) {
        const t = text(scene, x + 24, y, label, 17, COLOR.muted).setOrigin(0, 0.5);
        put([scene.add.circle(x + 9, y, 8, color), t]);
        x += 52 + t.width;
      }
      y += 26;
      const bw = (w - 36) / 4;
      const boxes: [string, string][] = [['가장 짧은 길', `${st.shortest}칸`], ['갈림길', `${st.forks}곳`], ['관문', `${st.gates}개`], ['도착 칸', `${st.goals}개`]];
      boxes.forEach(([label, value], i) => put(statBox(scene, i * (bw + 12), y, bw, 88, label, value)));
      y += 106;
      const keepers = map.keepers.map((k) => keeper(k.keeper).name);
      const lines = [
        `칸은 모두 ${st.tiles}개예요`,
        keepers.length ? `지키는 수문장: ${keepers.join(', ')}` : '수문장이 없는 맵이에요',
        ...(own ? [`${week ? '이번 주의 맵 · ' : ''}${own.base.name}에서 ${Object.keys(own.edits).length}칸 바뀌었어요`] : []),
        own && !week ? '내 맵 판은 등유·전적·칭호에 들어가지 않아요' : `기본 등유 ${map.baseGp}`,
        ...(mine ? [mine] : []),
      ];
      for (const line of lines) {
        put(fitText(text(scene, 4, y + 14, line, 19, COLOR.ink).setOrigin(0, 0.5), w - 8));
        y += 32;
      }
      return y;
    },
  });
}
