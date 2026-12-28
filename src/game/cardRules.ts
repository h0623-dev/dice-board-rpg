import { GameObjects, Scene } from 'phaser';
import { CUSTOM_HANDS, ITEMS, ITEM_IDS, MANNER_BANNED, roomRule, toggleCustomItem, type RoomSettings } from '../rules';
import { leather } from './chrome';
import { assetId } from './assets';
import { COLOR, button, fitText, text, onPress } from './theme';

const BAD = '#ff8a7a';

/**
 * 사용자 지정 룰 창: 카드 21종 켜기·끄기, 시작 손패 장수 (기획서 14절 「사용자 지정(카드별 켜기·끄기)」).
 * 한 기기용 대기방과 온라인 대기방이 함께 씀. change가 없으면 보기만 (온라인 방장이 아닌 사람).
 */
export function cardRulesPanel(scene: Scene, room: RoomSettings, close: () => void, change: ((next: RoomSettings) => void) | null): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const on = new Set(roomRule(room).itemPool);
  const parts: GameObjects.GameObject[] = [];
  parts.push(scene.add.rectangle(0, 0, W, H, COLOR.bg, 1).setOrigin(0).setInteractive());
  parts.push(leather(scene, 0, 0, W, H));
  parts.push(scene.add.rectangle(0, 0, W, 64, 0x000000, 0.25).setOrigin(0));
  parts.push(text(scene, 18, 32, '사용자 지정 룰', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  parts.push(button(scene, W - 150, 8, change ? '완료' : '닫기', close, { w: 138, h: 48, size: 21, align: 'center' }));
  const head = change ? `카드를 눌러 켜고 끔 · 켠 카드 ${on.size}종만 판에 나옴` : `방장이 고른 카드 ${on.size}종만 판에 나옴`;
  parts.push(fitText(text(scene, 18, 76, head, 17, COLOR.muted, { fontStyle: 'bold' }), W - 36));

  // 카드 21장: 3줄씩 7단
  const cols = 3;
  const gap = 8;
  const top = 106;
  const bottom = H - 196;
  const cw = Math.floor((W - 24 - gap * (cols - 1)) / cols);
  const ch = Math.min(150, Math.floor((bottom - top - gap * 6) / 7));
  ITEMS.forEach((it, k) => {
    const x = 12 + (k % cols) * (cw + gap);
    const y = top + Math.floor(k / cols) * (ch + gap);
    const lit = on.has(it.id);
    const bg = scene.add.rectangle(x, y, cw, ch, lit ? 0x3a2a14 : 0x1a1410, lit ? 0.95 : 0.7).setOrigin(0).setStrokeStyle(lit ? 3 : 1, lit ? 0xf2c14e : COLOR.line);
    if (change) onPress(bg.setInteractive({ useHandCursor: true }), () => change(toggleCustomItem(room, it.id)));
    parts.push(bg);
    const key = assetId.item(it.id);
    const pic = ch - 44;
    if (scene.textures.exists(key)) {
      const img = scene.add.image(x + cw / 2, y + 6 + pic / 2, key);
      img.setScale(Math.min(pic / img.height, (cw - 12) / img.width)).setAlpha(lit ? 1 : 0.3);
      parts.push(img);
    } else parts.push(scene.add.rectangle(x + cw / 2, y + 6 + pic / 2, pic * 0.7, pic, 0x5a4a30, lit ? 1 : 0.3));
    parts.push(fitText(text(scene, x + cw / 2, y + ch - 34, it.name, 17, lit ? COLOR.ink : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5, 0), cw - 10));
    parts.push(text(scene, x + cw - 8, y + 6, lit ? '켬' : '끔', 17, lit ? '#ffe08a' : BAD, { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(1, 0));
  });

  const hand = room.customHand ?? 3;
  if (change) {
    // 아래: 한꺼번에 바꾸기 + 시작 손패
    const set = (ids: readonly string[]) => change({ ...room, customItems: ITEM_IDS.filter((i) => ids.includes(i)) });
    const bw = Math.floor((W - 24 - gap * 2) / 3);
    parts.push(button(scene, 12, H - 180, '모두 켜기', () => set(ITEM_IDS), { w: bw, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
    parts.push(button(scene, 12 + bw + gap, H - 180, '매너전처럼', () => set(ITEM_IDS.filter((i) => !MANNER_BANNED.includes(i))), { w: bw, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
    parts.push(button(scene, 12 + (bw + gap) * 2, H - 180, '모두 끄기', () => set([]), { w: bw, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
    parts.push(
      button(scene, 12, H - 110, `시작 손패 · ${hand}장   ▶`, () => change({ ...room, customHand: CUSTOM_HANDS[(CUSTOM_HANDS.indexOf(hand) + 1) % CUSTOM_HANDS.length] }), { w: W - 24, h: 60, size: 21, color: COLOR.subtle }),
    );
  } else parts.push(text(scene, 18, H - 100, `시작 손패 · ${hand}장`, 21, COLOR.ink, { fontStyle: 'bold' }));
  if (on.size === 0) parts.push(text(scene, W / 2, H - 196, '⚠ 카드를 1종 이상 켜야 시작할 수 있습니다', 17, BAD, { fontStyle: 'bold' }).setOrigin(0.5, 1));
  return scene.add.container(0, 0, parts);
}
