/// <reference types="node" />
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * 게임이 실행 중에 쓰는 것은 그림 id와 경로뿐이다.
 * art/manifest.json에는 Codex 지시문·메모가 길게 들어 있어 (300KB 넘음) 그대로 넣으면 휴대폰 첫 로딩이 느려짐.
 */
export function slimManifest(raw: string): string {
  const m = JSON.parse(raw) as { assets: { id: string; path: string }[] };
  return JSON.stringify({ assets: m.assets.filter((a) => a.path.startsWith('assets/images/')).map(({ id, path }) => ({ id, path })) });
}

/** 빌드 전용: 게임 코드가 불러오는 art/manifest.json을 id·경로만 남긴 작은 목록으로 바꿈 (개발 서버·테스트는 원본 그대로) */
export function slimManifestPlugin(): Plugin {
  return {
    name: 'slim-art-manifest',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (!id.replace(/\\/g, '/').endsWith('/art/manifest.json')) return null;
      return slimManifest(readFileSync(id, 'utf8'));
    },
  };
}
