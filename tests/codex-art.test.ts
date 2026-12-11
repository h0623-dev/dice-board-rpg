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
  mkdirSync(join(root, 'art/refs/maps'), { recursive: true });
  writeFileSync(join(root, 'art/refs/maps/ring-woods-layout.png'), 'x');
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
      { id: 'keeper-armor-bug', path: 'assets/images/keepers/armor-bug.png', kind: 'keeper', status: 'requested', size: '768x768', transparent: true },
      { id: 'map-bg-ring-woods', path: 'assets/images/maps/ring-woods.png', kind: 'map-bg', status: 'requested', size: '1536x1024' },
      { id: 'map-bg-gate-corridor', path: 'assets/images/maps/gate-corridor.png', kind: 'map-bg', status: 'generated', size: '1536x1024' },
    ],
  };
  return { root, m };
}

describe('Codex 그림 연결', () => {
  it('Codex 몫만 고르고, 3D 기준 그림은 카드 일러스트가 있어야 그릴 차례', () => {
    const { root, m } = fixture();
    const p = pendingCodexArt(root, m);
    expect(p.ready.map((e) => e.id)).toEqual(['chessman-card-belk', 'chessman-piece-toan', 'chessman-ref-ragen', 'chessman-piece-ragen', 'tile-icon-jail', 'keeper-armor-bug', 'map-bg-ring-woods']);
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

  it('맵 배경은 배치 안내도를 참고 그림으로 보내고 그 자리에 흙길만 그리라고 한다', () => {
    const { root, m } = fixture();
    const e = m.assets.find((a) => a.id === 'map-bg-ring-woods')!;
    const refs = referencesFor(root, m, e);
    expect(refs).toEqual(['art/refs/maps/ring-woods-layout.png']);
    const text = codexPrompt(e, refs);
    expect(text).toContain('ring-woods-layout.png');
    expect(text).toContain('띠 폭 그대로 밝은 흙길');
    // 안내도가 없는 맵은 참고 그림 없이
    expect(referencesFor(root, m, m.assets.find((a) => a.id === 'map-bg-gate-corridor')!)).toEqual([]);
  });

  it('수문장은 완성된 말 그림을 화풍 참고로 보내고, 말 그림이 없으면 참고 없이 그린다', () => {
    const { root, m } = fixture();
    const keeper = m.assets.find((a) => a.id === 'keeper-armor-bug')!;
    expect(referencesFor(root, m, keeper)).toEqual([]);
    mkdirSync(join(root, 'assets/images/chessmen/pieces'), { recursive: true });
    writeFileSync(join(root, 'assets/images/chessmen/pieces/toan.png'), 'x');
    m.assets.find((a) => a.id === 'chessman-piece-toan')!.status = 'generated';
    const refs = referencesFor(root, m, keeper);
    expect(refs).toEqual(['assets/images/chessmen/pieces/toan.png']);
    const text = codexPrompt(keeper, refs);
    expect(text).toContain('수문장 몬스터');
    expect(text).toContain('투명');
  });

  it('발판 아이콘은 완성된 아이콘 2장(보물상자 먼저)으로 세트를 맞추고, 아직 없으면 말 그림 1장', () => {
    const { root, m } = fixture();
    const jail = m.assets.find((a) => a.id === 'tile-icon-jail')!;
    expect(referencesFor(root, m, jail)).toEqual([]);
    mkdirSync(join(root, 'assets/images/chessmen/pieces'), { recursive: true });
    writeFileSync(join(root, 'assets/images/chessmen/pieces/ragen.png'), 'x');
    expect(referencesFor(root, m, jail)).toEqual(['assets/images/chessmen/pieces/ragen.png']);
    expect(codexPrompt(jail, ['assets/images/chessmen/pieces/ragen.png'])).toContain('상징 하나만 게임 아이콘으로');
    mkdirSync(join(root, 'assets/images/tiles'), { recursive: true });
    for (const f of ['chest.webp', 'luck.webp', 'start.webp']) writeFileSync(join(root, 'assets/images/tiles', f), 'x');
    m.assets.push(
      { id: 'tile-icon-luck', path: 'assets/images/tiles/luck.webp', kind: 'tile-icon', status: 'generated' },
      { id: 'tile-icon-chest', path: 'assets/images/tiles/chest.webp', kind: 'tile-icon', status: 'generated' },
      { id: 'tile-icon-start', path: 'assets/images/tiles/start.webp', kind: 'tile-icon', status: 'generated' },
    );
    const refs = referencesFor(root, m, jail);
    expect(refs).toEqual(['assets/images/tiles/chest.webp', 'assets/images/tiles/luck.webp']);
    expect(codexPrompt(jail, refs)).toContain('같은 세트');
  });
});
