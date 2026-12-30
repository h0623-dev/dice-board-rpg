// 맵 미리보기 창 [제안 2026-12-17]: 대기방·온라인 방에서 고른 맵의 길 모양과 수치
import type { Scene } from 'phaser';
import { isWeekMap, keeper, mapOverview, readMyMap, type MapDef } from '../rules';
import { COLOR, TILE_STYLE, button, fitText, text } from './theme';

/** 길 모양 + 출발·도착·갈림길·수문장·관문 표시 + 칸 수·수문장 이름·기본 등유. 바깥이나 닫기를 누르면 닫힘 */
export function mapPreview(scene: Scene, map: MapDef, mine?: string, act?: { label: string; run: () => void }): void {
  const { width: W, height: H } = scene.scale;
  const st = mapOverview(map);
  const bw = W - 40;
  const gh = 420;
  const own = readMyMap(map.id);
  const bh = gh + (own ? 390 : 330);
  const top = (H - bh) / 2;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
  const box = scene.add.rectangle(W / 2, H / 2, bw, bh, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
  const c = scene.add.container(0, 0, [shade, box]).setDepth(1000);
  c.add(fitText(text(scene, W / 2, top + 34, map.name, 26, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), bw - 40));
  // 길 모양: 칸 좌표를 상자에 맞춰 줄임
  const xs = map.tiles.map((t) => t.pos[0]);
  const ys = map.tiles.map((t) => t.pos[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const spanX = Math.max(1, Math.max(...xs) - x0);
  const spanY = Math.max(1, Math.max(...ys) - y0);
  const area = { x: 40, y: top + 70, w: bw - 40, h: gh - 20 };
  const s = Math.min(area.w / spanX, area.h / spanY);
  const ox = area.x + (area.w - spanX * s) / 2;
  const oy = area.y + (area.h - spanY * s) / 2;
  const at = new Map(map.tiles.map((t) => [t.id, { x: ox + (t.pos[0] - x0) * s, y: oy + (t.pos[1] - y0) * s }]));
  const g = scene.add.graphics();
  c.add(g);
  g.lineStyle(4, 0xe8dcc0, 0.7);
  for (const t of map.tiles) for (const n of t.next) {
    const [a, b] = [at.get(t.id)!, at.get(n)!];
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  // 관문은 이어진 곳까지 옅은 선
  g.lineStyle(2, 0x5fd3c8, 0.6);
  for (const t of map.tiles) if (t.warpTo) {
    const [a, b] = [at.get(t.id)!, at.get(t.warpTo)!];
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  const keeperTiles = new Set(map.keepers.map((k) => k.tile));
  for (const t of map.tiles) {
    const p = at.get(t.id)!;
    if (t.kind === 'goal') g.fillStyle(COLOR.goldN, 1).fillCircle(p.x, p.y, 11);
    else if (t.kind === 'start') g.fillStyle(0x5fa8d3, 1).fillCircle(p.x, p.y, 10);
    else if (keeperTiles.has(t.id)) g.fillStyle(0xd04a3a, 1).fillCircle(p.x, p.y, 9);
    else if (t.warpTo) g.fillStyle(0x5fd3c8, 1).fillCircle(p.x, p.y, 7);
    else if (t.next.length > 1) g.fillStyle(0xffffff, 1).fillCircle(p.x, p.y, 7);
    else if (own && t.kind !== 'empty') g.fillStyle(TILE_STYLE[t.kind].color, 1).fillCircle(p.x, p.y, 7);
    else g.fillStyle(0xb8a888, 1).fillCircle(p.x, p.y, 4);
  }
  // 표시 설명
  const legend: [number, string][] = [[0x5fa8d3, '출발'], [COLOR.goldN, '도착'], [0xffffff, '갈림길'], [0xd04a3a, '수문장'], [0x5fd3c8, '관문']];
  let lx = 44;
  const ly = top + gh + 72;
  for (const [col, label] of legend) {
    c.add(scene.add.circle(lx + 8, ly, 8, col));
    const tx = text(scene, lx + 22, ly, label, 17, COLOR.ink).setOrigin(0, 0.5);
    c.add(tx);
    lx += 40 + tx.width;
  }
  const keepers = map.keepers.map((k) => keeper(k.keeper).name);
  const lines = [
    `도착까지 가장 짧게 ${st.shortest}칸 · 칸 ${st.tiles}개`,
    `도착 칸 ${st.goals}개 · 갈림길 ${st.forks}곳 · 관문 ${st.gates}개`,
    `수문장 ${st.keepers}${keepers.length ? ` (${keepers.join(', ')})` : ''}`,
    ...(own && isWeekMap(map.id, new Date()) ? [`이번 주의 맵 · ${own.base.name}에서 ${Object.keys(own.edits).length}칸 바뀜`, `기본 등유 ${map.baseGp} · 보통 맵처럼 전적과 칭호에 들어가요`] : own ? [`${own.base.name}에서 ${Object.keys(own.edits).length}칸 바꾼 내 맵`, '내 맵 판은 등유·전적·칭호에 들어가지 않아요'] : [`기본 등유 ${map.baseGp}`]),
    ...(mine ? [mine] : []),
  ];
  c.add(text(scene, 44, ly + 30, lines.join('\n'), 19, COLOR.ink, { lineSpacing: 8, wordWrap: { width: bw - 48, useAdvancedWrap: true } }));
  const close = () => c.destroy();
  if (act) {
    c.add(button(scene, W / 2 - 230, top + bh - 66, act.label, () => (close(), act.run()), { w: 270, h: 52, size: 20, align: 'center' }));
    c.add(button(scene, W / 2 + 50, top + bh - 66, '닫기', close, { w: 180, h: 52, size: 20, align: 'center', color: COLOR.subtle }));
  } else c.add(button(scene, W / 2 - 100, top + bh - 66, '닫기', close, { w: 200, h: 52, size: 20, align: 'center' }));
  shade.on('pointerdown', close);
}
