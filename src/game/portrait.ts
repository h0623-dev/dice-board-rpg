import { Display, GameObjects, Scene } from 'phaser';
import { chessman } from '../rules';
import { assetId } from './assets';
import { wideCard } from './sharpArt';
import { ATTR_COLORS, personalName, text } from './theme';

/**
 * 체스맨 얼굴·카드 그림. Codex 카드 일러스트가 있으면 잘라서 쓰고,
 * 없으면 속성 색 단색 칸 + 이름 (코드로 그린 플레이스홀더).
 */

/** 그림을 상자에 꽉 차게 (가로 가운데, 세로는 focusY 비율 위치를 기준으로 잘라냄) */
export function coverImage(scene: Scene, key: string, x: number, y: number, w: number, h: number, focusY = 0): GameObjects.Image {
  return cover(scene.add.image(0, 0, key).setOrigin(0), x, y, w, h, focusY);
}

function cover(img: GameObjects.Image, x: number, y: number, w: number, h: number, focusY: number): GameObjects.Image {
  const s = Math.max(w / img.width, h / img.height);
  const [cw, ch] = [w / s, h / s];
  const [cx, cy] = [(img.width - cw) / 2, (img.height - ch) * focusY];
  return img.setCrop(cx, cy, cw, ch).setScale(s).setPosition(x - cx * s, y - cy * s);
}

/** 이보다 넓게 보이는 카드 그림은 큰 판을 씀 (목록용 작은 판은 너비 384점) */
const WIDE = 250;

/** 카드 일러스트를 상자에 꽉 차게. 넓은 상자면 큰 판을 받아 갈아입힘 */
export function cardCover(scene: Scene, card: string, x: number, y: number, w: number, h: number, focusY = 0): GameObjects.Image {
  return (w > WIDE && wideCard(scene, card, (img) => cover(img, x, y, w, h, focusY))) || coverImage(scene, card, x, y, w, h, focusY);
}

/** 카드 일러스트 크기 상자 (도감, 상세, 전투 창) */
export function chessmanPortrait(scene: Scene, id: string, x: number, y: number, w: number, h: number): GameObjects.GameObject[] {
  const def = chessman(id);
  const card = assetId.card(id);
  if (scene.textures.exists(card)) return [cardCover(scene, card, x, y, w, h, 0.1)];
  const piece = assetId.piece(id);
  const out: GameObjects.GameObject[] = [scene.add.rectangle(x, y, w, h, ATTR_COLORS[def.attribute]).setOrigin(0)];
  if (scene.textures.exists(piece)) {
    const img = scene.add.image(x + w / 2, y + h - 4, piece).setOrigin(0.5, 1);
    img.setScale(Math.min((w * 0.95) / img.width, (h * 0.95) / img.height));
    out.push(img);
  } else {
    const name = personalName(def.name);
    out.push(text(scene, x + w / 2, y + h / 2, name, Math.round(Math.min(w / (name.length + 0.6), h * 0.3)), '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
  }
  return out;
}

/** 작은 정사각 얼굴 (패널의 유닛 줄) */
export function chessmanFace(scene: Scene, id: string, x: number, y: number, size: number, ring: number): GameObjects.GameObject[] {
  const def = chessman(id);
  const out: GameObjects.GameObject[] = [scene.add.rectangle(x, y, size, size, ATTR_COLORS[def.attribute]).setOrigin(0).setStrokeStyle(3, ring)];
  const card = assetId.card(id);
  const piece = assetId.piece(id);
  if (scene.textures.exists(card)) {
    const img = scene.add.image(x, y, card).setOrigin(0, 0);
    const side = img.width * 0.56;
    const [cx, cy] = [img.width * 0.22, img.height * 0.04];
    const s = size / side;
    out.push(img.setCrop(cx, cy, side, side).setScale(s).setPosition(x - cx * s, y - cy * s));
  } else if (scene.textures.exists(piece)) {
    const img = scene.add.image(x, y, piece).setOrigin(0, 0);
    const side = img.width * 0.5;
    const [cx, cy] = [img.width * 0.25, img.height * 0.05];
    const s = size / side;
    out.push(img.setCrop(cx, cy, side, side).setScale(s).setPosition(x - cx * s, y - cy * s));
  } else {
    out.push(text(scene, x + size / 2, y + size / 2, personalName(def.name).slice(0, 1), Math.round(size * 0.5), '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
  }
  return out;
}

/**
 * 판 위 말에 쓰는 둥근 얼굴: 카드 일러스트의 얼굴 부분을 원으로 잘라 텍스처로 한 번만 만든다.
 * 카드 일러스트가 없으면 null (말 그림 또는 플레이스홀더를 씀)
 */
export function faceTexture(scene: Scene, id: string): string | null {
  const key = `face-${id}`;
  if (scene.textures.exists(key)) return key;
  const card = assetId.card(id);
  if (!scene.textures.exists(card)) return null;
  const src = scene.textures.get(card).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const size = 160;
  const canvas = Display.Canvas.CanvasPool.create2D(scene, size, size);
  const ctx = canvas.getContext('2d')!;
  // 카드 구도(허리 위 상반신)에서 얼굴은 가로 가운데, 세로 25% 근처
  const side = src.width * 0.5;
  const [sx, sy] = [src.width * 0.5 - side / 2, src.height * 0.26 - side / 2];
  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(src, sx, sy, side, side, 0, 0, size, size);
  ctx.restore();
  // 다 그린 뒤에 한 번만 그림 장치로 보냄
  scene.textures.addCanvas(key, canvas);
  return key;
}
