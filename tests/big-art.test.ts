import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import sources from '../art/big-sources.json';
import manifest from '../art/manifest.json';
import { ASSET_URLS, assetId } from '../src/game/assets';
import { isLateArt } from '../src/game/battleArt';
import { bigId } from '../src/game/sharpArt';
import { CHESSMEN, KEEPERS, MAPS } from '../src/rules';

const root = resolve(__dirname, '..');
const DIR = 'assets/images/big';
const files = readdirSync(resolve(root, DIR)).map((f) => f.replace(/\.webp$/, ''));
const byId = new Map(manifest.assets.map((a) => [a.id, a]));
const HOW = '원본 그림이 바뀌었거나 빠짐: tools/sharpen.py를 돌려 주세요';

describe('크게 볼 때 쓰는 또렷한 그림', () => {
  it('맵, 말 그림, 수문장, 카드에 모두 있고 처음에는 받지 않는다', () => {
    const want = [...MAPS.map((m) => assetId.map(m.id)), ...CHESSMEN.flatMap((c) => [assetId.piece(c.id), assetId.card(c.id)]), ...KEEPERS.map((k) => assetId.keeper(k.id))];
    expect([...new Set(want)].filter((id) => ASSET_URLS.has(id) && !ASSET_URLS.has(bigId(id))), HOW).toEqual([]);
    expect(files.filter((id) => !isLateArt(bigId(id)))).toEqual([]);
  });

  it('늘 올려 두는 카드는 작은 판이다', async () => {
    const small = readdirSync(resolve(root, 'assets/images/small')).map((f) => f.replace(/\.webp$/, ''));
    expect(CHESSMEN.map((c) => assetId.card(c.id)).filter((id) => !small.includes(id)), HOW).toEqual([]);
    expect(small.filter((id) => !ASSET_URLS.get(id)?.includes('/small/'))).toEqual([]);
    const m = await sharp(readFileSync(resolve(root, `assets/images/small/${small[0]}.webp`))).metadata();
    expect([m.width, m.height]).toEqual([384, 512]);
  });

  it('지금 원본에서 만든 것이다 (Codex가 다시 그리면 함께 바꿈)', () => {
    const mark = (p: string) => createHash('sha1').update(readFileSync(resolve(root, p))).digest('hex').slice(0, 12);
    expect(files.filter((id) => !byId.has(id) || (sources as Record<string, string>)[id] !== mark(byId.get(id)!.path)), HOW).toEqual([]);
  });

  it('한 장이 1.5메가를 넘지 않고, 그 자리에서 키운 그림은 적어 둔 배율대로다', async () => {
    expect(files.filter((id) => statSync(resolve(root, DIR, `${id}.webp`)).size > 1.5e6)).toEqual([]);
    const wrong: string[] = [];
    for (const a of manifest.assets as { id: string; path: string; size?: string; sharpened?: number }[]) {
      if (!a.sharpened || !a.size || !existsSync(resolve(root, a.path))) continue;
      const m = await sharp(readFileSync(resolve(root, a.path))).metadata();
      const [w, h] = a.size.split('x').map((n) => Math.round(Number(n) * a.sharpened!));
      if (m.width !== w || m.height !== h) wrong.push(`${a.id} ${m.width}x${m.height}`);
    }
    expect(wrong, HOW).toEqual([]);
  });

  it('말 그림과 동작 그림은 높이가 같다 (전투에서 갈아입어도 크기가 그대로)', () => {
    const height = (a: { size?: string; sharpened?: number }) => Number(a.size!.split('x')[1]) * (a.sharpened ?? 1);
    const pose = manifest.assets.filter((a) => a.kind === 'chessman-pose') as { size?: string; sharpened?: number }[];
    const piece = manifest.assets.find((a) => a.kind === 'chessman-piece')!;
    expect([...new Set(pose.map(height))]).toEqual([Number(piece.size!.split('x')[1]) * 1.5]);
  });
});
