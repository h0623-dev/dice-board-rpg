import { readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import manifest from '../art/manifest.json';
import { slimManifest } from '../scripts/lib/slim-manifest';

/**
 * 휴대폰 첫 로딩 (2026-12-11 사용자 요청 "로딩 줄여 줘"):
 * 게임 그림은 화면에 보이는 크기에 맞춘 webp로만 넣는다. codex-art 후처리가 manifest size로 줄임.
 */
const shipped = manifest.assets.filter((a) => a.path.startsWith('assets/images/') && (() => {
  try {
    return statSync(a.path).isFile();
  } catch {
    return false;
  }
})());

describe('게임 그림 용량', () => {
  it('그림 파일이 있음', () => {
    expect(shipped.length).toBeGreaterThan(50);
  });

  it('모두 webp이고 한 장이 700KB를 넘지 않음', () => {
    const bad = shipped.filter((a) => !a.path.endsWith('.webp') || statSync(a.path).size > 700 * 1024).map((a) => a.path);
    expect(bad).toEqual([]);
  });

  it('말 그림·수문장·카드·발판 아이콘·맵은 manifest 크기 그대로 (화면 표시 크기에 맞춤)', async () => {
    const kinds = new Set(['chessman-piece', 'keeper', 'chessman-card', 'tile-icon', 'map-bg']);
    const wrong: string[] = [];
    for (const a of shipped.filter((x) => kinds.has(x.kind))) {
      const m = await sharp(readFileSync(a.path)).metadata();
      if (`${m.width}x${m.height}` !== a.size) wrong.push(`${a.path} ${m.width}x${m.height} (manifest ${a.size})`);
    }
    expect(wrong).toEqual([]);
  });

  it('말 그림·수문장은 384, 카드는 576×768 이하', () => {
    const size = (k: string) => manifest.assets.find((a) => a.kind === k)?.size;
    expect(size('chessman-piece')).toBe('384x384');
    expect(size('keeper')).toBe('384x384');
    expect(size('chessman-card')).toBe('576x768');
  });
});

describe('빌드용 그림 목록 줄이기', () => {
  it('게임 그림의 id·경로만 남김', () => {
    const raw = JSON.stringify({
      version: 1,
      assets: [
        { id: 'keeper-a', path: 'assets/images/keepers/a.webp', kind: 'keeper', prompt: '긴 지시문'.repeat(100), notes: '메모' },
        { id: 'chessman-ref-a', path: 'art/refs/chessmen/a.jpg', kind: 'chessman-ref', prompt: '기준 그림' },
      ],
    });
    expect(JSON.parse(slimManifest(raw))).toEqual({ assets: [{ id: 'keeper-a', path: 'assets/images/keepers/a.webp' }] });
  });

  it('실제 manifest는 10분의 1 아래로 줄어듦', () => {
    const raw = readFileSync('art/manifest.json', 'utf8');
    expect(slimManifest(raw).length).toBeLessThan(raw.length / 10);
  });
});
