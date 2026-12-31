/**
 * 맵 배경 그림용 배치 안내도: Codex가 지형을 그릴 때 길(발판 자리)이 어디인지 알 수 있게
 * 맵 좌표를 게임과 똑같이 옮겨 선과 점만 그린 PNG를 만든다 (그림이 아니라 위치 안내용 도형).
 *   npm run map-guide -- <맵 id...>   (생략하면 전부)
 *   npm run map-guide -- journey          (원정길 세로 지도)
 * 결과: art/refs/maps/<맵 id>-layout.png (1536×1024, 게임에서 배경을 꽉 채워 놓는 방식과 같은 좌표)
 */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { TRAIL_SPOTS, coverFit, worldLayout } from '../src/game/layout';
import { MAPS } from '../src/rules';

const root = resolve(import.meta.dirname, '..');
const [W, H] = [1536, 1024];

/** 원정길 세로 지도(1024×1536)의 길과 구간 자리 */
async function trail(): Promise<string> {
  const [w, h] = [1024, 1536];
  const at = TRAIL_SPOTS.map(([u, v]) => [Math.round(u * w), Math.round(v * h)]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#cfd6c4"/><polyline points="${at.map((p) => p.join()).join(' ')}" fill="none" stroke="#9a8460" stroke-width="52" stroke-linejoin="round" stroke-linecap="round"/><g fill="#7a6648">${at.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="62" ry="44"/>`).join('')}</g></svg>`;
  mkdirSync(join(root, 'art/refs/maps'), { recursive: true });
  const out = 'art/refs/maps/journey-layout.png';
  await sharp(Buffer.from(svg)).png().toFile(join(root, out));
  return out;
}

async function guide(mapId: string): Promise<string> {
  const map = MAPS.find((m) => m.id === mapId);
  if (!map) throw new Error(`없는 맵: ${mapId}`);
  const l = worldLayout(map);
  // 게임은 그림을 월드에 꽉 채워 가운데 맞춤 → 그 반대로 월드 좌표를 그림 좌표로
  const fit = coverFit(l.width, l.height, W, H);
  const at = (id: string) => ({ x: (l.pos[id].x - fit.x) / fit.scale, y: (l.pos[id].y - fit.y) / fit.scale });
  const pad = (l.unit * 0.5) / fit.scale;
  const lines: string[] = [];
  for (const t of map.tiles) {
    for (const n of t.next) {
      const [a, b] = [at(t.id), at(n)];
      lines.push(`<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`);
    }
  }
  const dots = map.tiles.map((t) => {
    const p = at(t.id);
    return `<ellipse cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" rx="${pad.toFixed(1)}" ry="${(pad * l.squash).toFixed(1)}"/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#cfd6c4"/>
  <g stroke="#9a8460" stroke-width="${(pad * 1.5).toFixed(1)}" stroke-linecap="round">${lines.join('')}</g>
  <g fill="#7a6648">${dots.join('')}</g>
</svg>`;
  mkdirSync(join(root, 'art/refs/maps'), { recursive: true });
  const out = `art/refs/maps/${mapId}-layout.png`;
  await sharp(Buffer.from(svg)).png().toFile(join(root, out));
  return out;
}

const ids = process.argv.slice(2).filter((a) => !a.startsWith('-'));
for (const id of ids.length ? ids : MAPS.map((m) => m.id)) console.log(`${id} → ${id === 'journey' ? await trail() : await guide(id)}`);
