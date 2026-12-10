import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { codexPrompt, isCodexItem, pendingCodexArt, referencesFor } from '../scripts/lib/codex-art';
import type { Manifest } from '../scripts/lib/manifest';

function fixture(): { root: string; m: Manifest } {
  const root = mkdtempSync(join(tmpdir(), 'codex-art-'));
  mkdirSync(join(root, 'assets/images/chessmen/cards'), { recursive: true });
  for (const f of ['ragen.webp', 'mirel.webp', 'toan.webp']) writeFileSync(join(root, 'assets/images/chessmen/cards', f), 'x');
  const card = (id: string, ext: string, status: string, producer: string) => ({ id: `chessman-card-${id}`, path: `assets/images/chessmen/cards/${id}.${ext}`, kind: 'chessman-card', status, producer, size: '864x1152' });
  const m: Manifest = {
    version: 1,
    styleGuide: 'art/STYLE_GUIDE.md',
    assets: [
      card('toan', 'webp', 'generated', 'z-image'),
      card('ragen', 'webp', 'generated', 'z-image'),
      card('mirel', 'webp', 'generated', 'z-image'),
      card('belk', 'png', 'requested', 'codex'),
      { id: 'chessman-ref-ragen', path: 'art/refs/chessmen/ragen.png', kind: 'chessman-ref', status: 'requested', producer: 'codex' },
      { id: 'chessman-ref-belk', path: 'art/refs/chessmen/belk.png', kind: 'chessman-ref', status: 'requested', producer: 'codex' },
      { id: 'chessman-model-ragen', path: 'art/models/chessmen/ragen.glb', kind: 'chessman-model', status: 'requested', producer: 'tripo' },
      { id: 'tile-icon-jail', path: 'assets/images/tiles/jail.png', kind: 'tile-icon', status: 'requested' },
    ],
  };
  return { root, m };
}

describe('Codex 그림 연결', () => {
  it('Codex 몫만 고르고, 3D 기준 그림은 카드 일러스트가 있어야 그릴 차례', () => {
    const { root, m } = fixture();
    const p = pendingCodexArt(root, m);
    expect(p.ready.map((e) => e.id)).toEqual(['chessman-card-belk', 'chessman-ref-ragen', 'tile-icon-jail']);
    expect(p.waiting.map((w) => w.entry.id)).toEqual(['chessman-ref-belk']);
    expect(isCodexItem(m.assets[6])).toBe(false);
    expect(pendingCodexArt(root, m, ['chessman-card']).ready.map((e) => e.id)).toEqual(['chessman-card-belk']);
  });

  it('카드는 완성된 카드 두 장(라겐·미렐 먼저), 기준 그림은 같은 인물 카드를 참고 그림으로', () => {
    const { root, m } = fixture();
    expect(referencesFor(root, m, m.assets[3])).toEqual(['assets/images/chessmen/cards/ragen.webp', 'assets/images/chessmen/cards/mirel.webp']);
    expect(referencesFor(root, m, m.assets[4])).toEqual(['assets/images/chessmen/cards/ragen.webp']);
    expect(referencesFor(root, m, m.assets[7])).toEqual([]);
  });

  it('지시문에 항목 id, 저장 경로, 커밋 금지가 들어간다', () => {
    const { root, m } = fixture();
    const text = codexPrompt(m.assets[3], referencesFor(root, m, m.assets[3]));
    expect(text).toContain('chessman-card-belk');
    expect(text).toContain('assets/images/chessmen/cards/belk.png');
    expect(text).toContain('ragen.webp, mirel.webp');
    expect(text).toContain('커밋');
  });
});
