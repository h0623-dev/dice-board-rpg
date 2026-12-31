import type { Loader } from 'phaser';
import manifest from '../../art/manifest.json';
import { baseMapId, type TileKind } from '../rules';

/**
 * art/manifest.json의 id로 그림을 찾는다.
 * 파일이 저장소에 있으면 빌드에 포함되고, 없으면 화면이 코드로 그린 플레이스홀더를 쓴다.
 * Codex 그림이 들어오면 코드를 고치지 않아도 자동으로 바뀜.
 */

export interface AssetEntry {
  id: string;
  path: string;
}

/** manifest 항목 중 실제 파일이 있는 것만 id → URL */
export function resolveAssets(entries: readonly AssetEntry[], files: Readonly<Record<string, string>>): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of entries) {
    const url = files[`/${e.path}`];
    if (url) out.set(e.id, url);
  }
  return out;
}

/** 시안 그림(concepts)은 기획 문서에만 쓰므로 게임에 넣지 않음. 카드 원본도 (아래 작은 판과 큰 판을 씀) */
const FILES = import.meta.glob<string>(['/assets/images/**/*.{png,jpg,jpeg,webp}', '!/assets/images/concepts/**', '!/assets/images/chessmen/cards/**'], { eager: true, query: '?url', import: 'default' });

export const ASSET_URLS = resolveAssets(manifest.assets, FILES);
// tools/sharpen.py가 만든 것: 크게 보일 때 쓰는 또렷한 판은 assets/images/big/<id>.webp → big-<id> (sharpArt.ts),
// 목록에 쓰는 작은 카드는 assets/images/small/<id>.webp → 원래 id (79장을 늘 올려 두므로 보이는 크기만큼만)
for (const [path, url] of Object.entries(FILES)) {
  const [, dir, id] = /^\/assets\/images\/(big|small)\/(.+)\.webp$/.exec(path) ?? [];
  if (id) ASSET_URLS.set(dir === 'big' ? `big-${id}` : id, url);
}

/** 게임 화면에 들어가는 그림 항목 수 (3D 모델·기준 그림 제외) */
export const IMAGE_TOTAL = manifest.assets.filter((a) => a.path.startsWith('assets/images/')).length;

/** 화면 요소 → manifest id 규칙 (AGENTS.md 이름 규칙과 같음) */
export const assetId = {
  piece: (chessman: string) => `chessman-piece-${chessman}`,
  card: (chessman: string) => `chessman-card-${chessman}`,
  keeper: (keeper: string) => `keeper-${keeper}`,
  item: (item: string) => `item-card-${item}`,
  /** 관문 3색은 흰 소용돌이 하나에 색을 입혀 쓰고, 질주 +3·+4는 같은 아이콘에 숫자만 얹음 (manifest 메모) */
  tile: (kind: TileKind) => (kind.startsWith('gate-') ? 'tile-icon-warp' : kind === 'dash3' || kind === 'dash4' ? 'tile-icon-dash' : `tile-icon-${kind}`),
  /** 내 맵은 바탕 맵의 지형 그림 */
  map: (map: string) => `map-bg-${baseMapId(map)}`,
  /** 싸울 때 뒤에 펼치는 풍경 */
  battleScene: (map: string) => `battle-bg-${baseMapId(map)}`,
  keyArt: 'title-keyart',
};

/** 그림 불러오기 상태 (game.registry). 타이틀을 먼저 띄우고 그림은 BootScene이 뒤에서 받음 */
export const ASSETS_READY = 'assetsReady';
export const ASSETS_PROGRESS = 'assetsProgress';
/** 첫 화면을 다 그렸음 (game.events). 그때 「불러오는 중」 그림판을 걷음 */
export const FIRST_LOOK = 'firstLook';

/** 받을 그림을 loader에 넣음. skip이 참인 id(이미 받은 것)는 건너뜀. 반환: 넣은 수 */
export function preloadAssets(load: Loader.LoaderPlugin, skip: (id: string) => boolean = () => false): number {
  let n = 0;
  for (const [id, url] of ASSET_URLS) {
    if (skip(id)) continue;
    load.image(id, url);
    n++;
  }
  return n;
}
