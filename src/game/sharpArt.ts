import type { GameObjects, Scene } from 'phaser';
import { ASSET_URLS } from './assets';
import { fetchBattleArt } from './battleArt';
import { sharpOn } from './sharp';

/**
 * 크게 보일 때 쓰는 또렷한 그림 [제안 2026-12-31]. assets/images/big/<id>.webp가 있으면 `big-<id>`로 찾음.
 * 같은 그림을 1.5~2배로 다시 선명하게 한 것이라 (tools/sharpen.py) 그림 내용은 같고, 처음에는 받지 않음.
 */
export const bigId = (id: string): string => `big-${id}`;

/** 지금 쓸 수 있는 것 가운데 가장 또렷한 그림 */
export const sharpest = (scene: Scene, id: string): string => (scene.textures.exists(bigId(id)) ? bigId(id) : id);

/** 그림만 바꿔 입힘: 화면에 보이는 크기는 그대로 (또렷한 그림과 동작 그림은 점이 더 촘촘함) */
export function dress<T extends GameObjects.Image>(img: T, key: string): T {
  const h = img.height;
  img.setTexture(key);
  if (h && img.height !== h) img.setScale((img.scaleX * h) / img.height, (img.scaleY * h) / img.height);
  return img;
}

const CARD = 'big-chessman-card-';

/** 큰 카드(한 장에 4메가)는 최근 것 keep장만 메모리에 두고, 어느 화면에서든 보이고 있는 것은 남김 */
export function trimCards(scene: Scene, keep = 6): void {
  const cards = scene.textures.getTextureKeys().filter((k) => k.startsWith(CARD));
  if (cards.length <= keep) return;
  const shown = new Set<string>();
  const look = (list: readonly GameObjects.GameObject[]): void => {
    for (const o of list) {
      const { texture, list: inner } = o as unknown as { texture?: { key: string }; list?: GameObjects.GameObject[] };
      if (texture) shown.add(texture.key);
      if (Array.isArray(inner)) look(inner);
    }
  };
  for (const s of scene.game.scene.scenes) look(s.children?.list ?? []);
  for (const k of cards.slice(0, cards.length - keep)) if (!shown.has(k)) scene.textures.remove(k);
}

/** 또렷한 그림을 받아 오면 swap을 부름 (이미 있으면 바로 true를 돌려주고 부르지 않음). 끈 휴대폰에서는 받지 않음 (always면 받음) */
export function wantSharp(scene: Scene, id: string, swap: (key: string) => void, always = false): boolean {
  const big = bigId(id);
  if (scene.textures.exists(big)) return true;
  if (!(always || sharpOn()) || !ASSET_URLS.has(big)) return false;
  void fetchBattleArt(scene, [big]).then(() => {
    if (scene.sys.isActive() && scene.textures.exists(big)) swap(big);
    if (big.startsWith(CARD)) trimCards(scene);
  });
  return false;
}

/** 카드 그림을 크게 펼쳐 그림. 처음에는 작은 판으로, 큰 판이 오면 갈아입힘. place는 그림 크기에 맞춰 자리를 잡음 (두 번 불릴 수 있음) */
export function wideCard(scene: Scene, id: string, place: (img: GameObjects.Image) => void): GameObjects.Image | null {
  if (!scene.textures.exists(id)) return null;
  const img = scene.add.image(0, 0, sharpest(scene, id)).setOrigin(0);
  place(img);
  wantSharp(scene, id, (big) => img.active && place(img.setTexture(big)), true);
  return img;
}
