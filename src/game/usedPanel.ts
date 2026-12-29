import type { GameObjects, Scene } from 'phaser';
import { item, itemName, type ItemId } from '../rules';
import { assetId } from './assets';
import { seatBadge } from './seatMark';
import { COLOR, button, fitText, onPress, text } from './theme';
import { USED_GAP, usedKinds, usedLayout, usedWhen, type UsedCard, type UsedKind } from './usedCards';

const LEFT = 36;
const DETAIL_H = 122;

/** 쓴 카드 창 [제안 2026-12-29]: 사람마다 쓴 카드를 그림으로. 누르면 아래에 효과와 쓴 턴 */
export function usedPanel(scene: Scene, list: readonly UsedCard[], people: readonly { id: number; name: string; hand: number }[], first: number | null, onClose?: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  const kinds = people.map((p) => usedKinds(list, p.id));
  const L = usedLayout(inner, H - 24 - 86 - DETAIL_H - 100, kinds.map((k) => k.length));
  const h = 86 + L.h + DETAIL_H + 100;
  const top = Math.max(12, Math.floor((H - h) / 2));
  const c = scene.add.container(0, 0).setDepth(970);
  const close = () => {
    c.destroy();
    onClose?.();
  };
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
  shade.on('pointerdown', close);
  c.add([shade, scene.add.rectangle(16, top, W - 32, h, 0x24170e).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive()]);
  c.add(text(scene, LEFT, top + 32, '쓴 카드', 27, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(text(scene, LEFT, top + 64, '최근에 쓴 것부터 · 붉은 테두리는 전투에서 낸 카드', 17, COLOR.muted).setOrigin(0, 0.5));

  const y0 = top + 86;
  const mark = scene.add.rectangle(0, 0, L.size + 8, L.size + 8).setStrokeStyle(4, 0xffffff).setVisible(false);
  const detail = scene.add.container(0, y0 + L.h);
  const show = (who: string, k: UsedKind, x: number, y: number): void => {
    mark.setPosition(x + L.size / 2, y + L.size / 2).setVisible(true);
    detail.removeAll(true);
    detail.add(scene.add.rectangle(LEFT, 0, inner, DETAIL_H - 10, 0x000000, 0.35).setOrigin(0).setStrokeStyle(1, COLOR.line));
    detail.add(fitText(text(scene, LEFT + 16, 24, `「${itemName(k.item)}」 · ${who}`, 21, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner - 32));
    detail.add(fitText(text(scene, LEFT + 16, 56, item(k.item).summary, 18, COLOR.ink).setOrigin(0, 0.5), inner - 32));
    detail.add(fitText(text(scene, LEFT + 16, 86, usedWhen(k), 17, COLOR.muted).setOrigin(0, 0.5), inner - 32));
  };

  let start: (() => void) | null = null;
  let latest = -1;
  people.forEach((p, i) => {
    const y = y0 + L.blocks[i].y;
    const total = kinds[i].reduce((n, k) => n + k.turns.length, 0);
    c.add(scene.add.rectangle(LEFT, y, inner, 2, COLOR.brass, 0.6).setOrigin(0));
    c.add(seatBadge(scene, LEFT, y + 23, 20, p.id));
    const right = text(scene, LEFT + inner, y + 23, `쓴 카드 ${total}장 · 손패 ${p.hand}장`, 18, COLOR.muted).setOrigin(1, 0.5);
    c.add([right, fitText(text(scene, LEFT + 30, y + 23, p.name, 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner - 50 - right.width)]);
    if (!kinds[i].length) c.add(text(scene, LEFT + 4, y + 46 + L.size / 2, '아직 쓴 카드가 없어요', 17, COLOR.muted).setOrigin(0, 0.5));
    kinds[i].forEach((k, n) => {
      const x = LEFT + (n % L.cols) * (L.size + USED_GAP);
      const cy = y + 46 + Math.floor(n / L.cols) * (L.size + USED_GAP);
      const pick = () => show(p.name, k, x, cy);
      c.add(cardFace(scene, k.item, x, cy, L.size));
      if (k.turns.length > 1) c.add(text(scene, x + L.size - 2, cy + L.size - 1, `×${k.turns.length}`, 18, '#ffffff', { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }).setOrigin(1, 1));
      c.add(onPress(scene.add.rectangle(x, cy, L.size, L.size, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true }), pick));
      // 처음에는 보려던 사람의(없으면 모두 가운데) 가장 최근 카드를 골라 둠
      const at = list.reduce((m, u, j) => (u.player === p.id && u.item === k.item ? j : m), -1);
      if (at > latest && (first === null || first === p.id)) [start, latest] = [pick, at];
    });
  });
  c.add([mark, detail]);
  if (start) (start as () => void)();
  else detail.add(text(scene, W / 2, DETAIL_H / 2 - 5, list.length ? '카드 그림을 누르면 효과를 보여 줘요' : '카드를 쓰면 여기에 모여요', 18, COLOR.muted).setOrigin(0.5));
  c.add(button(scene, W / 2 - 130, top + h - 84, '닫기', close, { w: 260, h: 62, size: 21, align: 'center' }));
  return c;
}

/** 카드 그림의 가운데를 네모로 잘라 (그림이 없으면 이름 두 글자) */
function cardFace(scene: Scene, id: ItemId, x: number, y: number, size: number): GameObjects.GameObject[] {
  const edge = item(id).timing === 'turn' ? COLOR.brass : 0xd05a4a;
  const out: GameObjects.GameObject[] = [scene.add.rectangle(x, y, size, size, COLOR.panel).setOrigin(0)];
  const key = assetId.item(id);
  if (scene.textures.exists(key)) {
    const img = scene.add.image(x, y, key).setOrigin(0);
    const side = Math.min(img.width, img.height);
    const [cx, cy] = [(img.width - side) / 2, (img.height - side) * 0.35];
    const s = size / side;
    out.push(img.setCrop(cx, cy, side, side).setScale(s).setPosition(x - cx * s, y - cy * s));
  } else out.push(text(scene, x + size / 2, y + size / 2, itemName(id).slice(0, 2), Math.round(size * 0.34), '#ffffff', { fontStyle: '800' }).setOrigin(0.5));
  out.push(scene.add.rectangle(x, y, size, size).setOrigin(0).setStrokeStyle(3, edge));
  return out;
}
