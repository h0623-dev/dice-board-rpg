import type { GameObjects, Scene } from 'phaser';
import { SLOT_ORDER, chessman, mapById, mapOverview, type Slot, type UnitConfig } from '../rules';
import { assetId } from './assets';
import { LOBBY_GAP, RULE_H } from './layout';
import { mapLabel } from './myMaps';
import { chessmanFace, chessmanPortrait, coverImage } from './portrait';
import { drawSeatShape } from './seatMark';
import { ATTR_COLORS, COLOR, PLAYER_COLORS, button, fitText, mix, personalName, text } from './theme';

// 방 화면의 조각들: 혼자 하기 대기방(LobbyScene)과 온라인 방(OnlineRoomScene)이 함께 씀

export type Put = (o: GameObjects.GameObject | GameObjects.GameObject[]) => unknown;

/** 자리 이름 (사용자 결정 2026-12-17: 공격 · 방어 · 지원. 지원 자리는 지력을 더함) */
export const SLOT_NAMES: Record<Slot, string> = { attack: '공격', defense: '방어', intellect: '지원' };
/** 자리 색 [제안 2026-12-17]: 편성 화면에서 자리를 한눈에 (공격 빨강 · 방어 파랑 · 지원 보라) */
export const SLOT_COLORS: Record<Slot, number> = { attack: 0xc8443a, defense: 0x3a72c8, intellect: 0x8a52c0 };

/** 고른 맵의 그림을 크게. 양옆 화살표(step이 있을 때)로 바꿈 */
export function mapBanner(scene: Scene, put: Put, y: number, h: number, o: { mapId: string; random: boolean; note?: string; step?: (d: 1 | -1) => void; right?: number }): void {
  const W = scene.scale.width;
  const map = mapById(o.mapId);
  const [x, w] = [12, W - 24];
  const key = assetId.map(map.id);
  if (!o.random && scene.textures.exists(key)) put(coverImage(scene, key, x, y, w, h, 0.45));
  else {
    put(scene.add.rectangle(x, y, w, h, 0x2c2038).setOrigin(0));
    if (o.random) put(text(scene, W / 2, y + h * 0.42, '?', Math.min(150, h * 0.6), '#ffd98a', { fontStyle: '900', stroke: '#1a0e08', strokeThickness: 14 }).setOrigin(0.5).setAlpha(0.9));
  }
  const veil = scene.add.graphics();
  veil.fillGradientStyle(0x140a08, 0x140a08, 0x140a08, 0x140a08, 0, 0, 0.94, 0.94).fillRect(x, y + h - 150, w, 150);
  veil.lineStyle(4, 0x2a1709, 1).strokeRect(x, y, w, h).lineStyle(2, COLOR.goldN, 1).strokeRect(x, y, w, h);
  put(veil);
  const st = o.random ? null : mapOverview(map);
  const wide = w - 36 - (o.right ?? 234);
  put(fitText(text(scene, x + 18, y + h - 62, o.random ? '무작위 맵' : mapLabel(o.mapId), 34, '#ffffff', { fontStyle: '900', stroke: '#1a0e08', strokeThickness: 7 }).setOrigin(0, 0.5), wide));
  const note = o.note ?? (st ? `가장 빠른 길 ${st.shortest}칸 · 갈림길 ${st.forks} · 수문장 ${st.keepers}` : '시작할 때 하나를 정해요');
  put(fitText(text(scene, x + 18, y + h - 24, note, 19, '#f3e2c0', { fontStyle: '600' }).setOrigin(0, 0.5), wide));
  if (!o.step) return;
  const bh = Math.min(88, h - 116);
  const ay = y + (h - 72 - bh) / 2;
  put(button(scene, x + 12, ay, '◀', () => o.step!(-1), { w: 60, h: bh, size: 30, align: 'center', color: COLOR.subtle }));
  put(button(scene, x + w - 72, ay, '▶', () => o.step!(1), { w: 60, h: bh, size: 30, align: 'center', color: COLOR.subtle }));
}

/** 자리 바탕: 그 자리의 색 띠와 무늬 */
export function seatPanel(scene: Scene, put: Put, x: number, y: number, w: number, h: number, seat: number, empty = false): void {
  const g = scene.add.graphics();
  g.fillStyle(mix(PLAYER_COLORS[seat], 0x160c06, empty ? 0.92 : 0.74), 0.96).fillRoundedRect(x, y, w, h, 14);
  g.fillStyle(PLAYER_COLORS[seat], empty ? 0.35 : 1).fillRoundedRect(x, y, 12, h, { tl: 14, bl: 14, tr: 0, br: 0 });
  g.lineStyle(2, mix(PLAYER_COLORS[seat], 0xffffff, 0.25), empty ? 0.25 : 0.8).strokeRoundedRect(x, y, w, h, 14);
  if (!empty) drawSeatShape(g, seat, x + 34, y + 28, 11, 0xffffff);
  put(g);
}

const inOrder = (u: UnitConfig) => SLOT_ORDER.flatMap((slot) => u.members.filter((m) => m.slot === slot));

/** 출전할 체스맨을 카드 그림으로 크게. 팀 사이는 조금 띄움 (left부터 right까지 채움) */
export function teamCards(scene: Scene, put: Put, units: readonly UnitConfig[], left: number, right: number, y: number, h: number): void {
  const count = units.reduce((n, u) => n + u.members.length, 0);
  // 적게 데려가면 카드를 넓게
  const cw = Math.floor(Math.min(156, (right - left - units.length * 10 - count * 4) / Math.max(1, count)));
  let cx = left;
  for (const u of units) {
    for (const m of inOrder(u)) {
      put(chessmanPortrait(scene, m.chessman, cx, y, cw, h));
      const g = scene.add.graphics();
      g.fillStyle(SLOT_COLORS[m.slot], 0.94).fillRect(cx, y + h - 28, cw, 28);
      g.lineStyle(3, ATTR_COLORS[chessman(m.chessman).attribute], 1).strokeRect(cx, y, cw, h);
      put([g, fitText(text(scene, cx + cw / 2, y + h - 14, `${SLOT_NAMES[m.slot]} · ${personalName(chessman(m.chessman).name)}`, 17, '#ffffff', { fontStyle: '700' }).setOrigin(0.5), cw - 8)]);
      cx += cw + 4;
    }
    cx += 10;
  }
}

/** 출전할 체스맨을 작은 얼굴로 한 줄 */
export function teamFaces(scene: Scene, put: Put, units: readonly UnitConfig[], x: number, y: number, face: number): void {
  for (const u of units) {
    for (const m of inOrder(u)) {
      put(chessmanFace(scene, m.chessman, x, y, face, ATTR_COLORS[chessman(m.chessman).attribute]));
      x += face + 3;
    }
    x += 8;
  }
}

/** 칸 하나: 이름, 지금 값, 누르면 (없으면 보기만), 보통과 다른지 */
export type Chip = [name: string, value: string, go: (() => void) | null, changed: boolean];

/** 룰 칸들: 위에 이름, 아래에 지금 값. 보통과 다르게 바꾼 것은 밝은 갈색 */
export function ruleChips(scene: Scene, put: Put, chips: readonly Chip[], x0: number, y: number, width: number, cols = 3): void {
  const w = (width - LOBBY_GAP * (cols - 1)) / cols;
  chips.forEach(([name, value, go, changed], i) => {
    const b = button(scene, x0 + (i % cols) * (w + LOBBY_GAP), y + Math.floor(i / cols) * (RULE_H + LOBBY_GAP), value, go ?? (() => undefined), { w, h: RULE_H, size: 22, align: 'center', color: changed ? 0x8a5a1c : go ? 0x4a3526 : 0x2c2019, labelY: 43 });
    b.addAt(text(scene, w / 2, 17, name, 17, '#e8c98a', { fontStyle: '700' }).setOrigin(0.5), 2);
    put(b);
  });
}
