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
  mkdirSync(join(root, 'art/refs/chessmen'), { recursive: true });
  writeFileSync(join(root, 'art/refs/chessmen/toan.jpg'), 'x');
  const card = (id: string, ext: string, status: string, producer: string) => ({ id: `chessman-card-${id}`, path: `assets/images/chessmen/cards/${id}.${ext}`, kind: 'chessman-card', status, producer, size: '864x1152' });
  const m: Manifest = {
    version: 1,
    styleGuide: 'art/STYLE_GUIDE.md',
    assets: [
      card('toan', 'webp', 'generated', 'z-image'),
      card('ragen', 'webp', 'generated', 'z-image'),
      card('mirel', 'webp', 'generated', 'z-image'),
      card('belk', 'png', 'requested', 'codex'),
      { id: 'chessman-ref-toan', path: 'art/refs/chessmen/toan.jpg', kind: 'chessman-ref', status: 'generated', producer: 'codex' },
      { id: 'chessman-piece-toan', path: 'assets/images/chessmen/pieces/toan.png', kind: 'chessman-piece', status: 'requested', producer: 'codex' },
      { id: 'chessman-ref-ragen', path: 'art/refs/chessmen/ragen.png', kind: 'chessman-ref', status: 'requested', producer: 'codex' },
      { id: 'chessman-ref-belk', path: 'art/refs/chessmen/belk.png', kind: 'chessman-ref', status: 'requested', producer: 'codex' },
      { id: 'chessman-piece-ragen', path: 'assets/images/chessmen/pieces/ragen.png', kind: 'chessman-piece', status: 'requested', producer: 'codex' },
      { id: 'chessman-piece-belk', path: 'assets/images/chessmen/pieces/belk.png', kind: 'chessman-piece', status: 'requested', producer: 'codex' },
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
    expect(p.ready.map((e) => e.id)).toEqual(['chessman-card-belk', 'chessman-piece-toan', 'chessman-ref-ragen', 'chessman-piece-ragen', 'tile-icon-jail']);
    expect(p.waiting.map((w) => w.entry.id)).toEqual(['chessman-ref-belk', 'chessman-piece-belk']);
    expect(isCodexItem(m.assets.find((a) => a.kind === 'chessman-model')!)).toBe(false);
    expect(pendingCodexArt(root, m, ['chessman-card']).ready.map((e) => e.id)).toEqual(['chessman-card-belk']);
  });

  it('카드는 완성된 카드 두 장(라겐·미렐 먼저), 기준 그림은 같은 인물 카드를 참고 그림으로', () => {
    const { root, m } = fixture();
    expect(referencesFor(root, m, m.assets[3])).toEqual(['assets/images/chessmen/cards/ragen.webp', 'assets/images/chessmen/cards/mirel.webp']);
    const byId = (id: string) => m.assets.find((a) => a.id === id)!;
    expect(referencesFor(root, m, byId('chessman-ref-ragen'))).toEqual(['assets/images/chessmen/cards/ragen.webp']);
    expect(referencesFor(root, m, byId('tile-icon-jail'))).toEqual([]);
    // 말 그림: 같은 인물 카드 + 완성된 기준 그림 (기준 그림이 아직 없으면 카드만)
    expect(referencesFor(root, m, byId('chessman-piece-toan'))).toEqual(['assets/images/chessmen/cards/toan.webp', 'art/refs/chessmen/toan.jpg']);
    expect(referencesFor(root, m, byId('chessman-piece-ragen'))).toEqual(['assets/images/chessmen/cards/ragen.webp']);
    expect(codexPrompt(byId('chessman-piece-toan'), ['a/toan.webp', 'b/toan.jpg'])).toContain('투명');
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
