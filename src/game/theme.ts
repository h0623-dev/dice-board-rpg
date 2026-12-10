import { GameObjects, Scene, type Types } from 'phaser';
import type { Attribute, Slot, Stat, TileKind } from '../rules';

export const FONT = '"IBM Plex Sans KR", "Malgun Gothic", sans-serif';

export const COLOR = {
  bg: 0x16202e,
  panel: 0x1e2a3a,
  panelDark: 0x141c28,
  line: 0x3a4a60,
  outline: 0x0e141d,
  button: 0x2f6fd6,
  buttonHover: 0x4a86e8,
  subtle: 0x3a4a60,
  subtleHover: 0x4d6080,
  ink: '#f4f1ea',
  muted: '#9fb0c4',
  gold: '#e9c46a',
  goldN: 0xe9c46a,
};

export const PLAYER_COLORS = [0xe76f51, 0x2a9d8f, 0x6c8ef5, 0xe9c46a, 0xb279d6, 0x8ac926, 0xff8fab, 0x9aa5b1];

/** art/STYLE_GUIDE.md 3절 속성 색 */
export const ATTR_COLORS: Record<Attribute, number> = { sword: 0xc8373a, cup: 0x2f6fd6, wand: 0x3c9a4a, disk: 0xd8a531, none: 0x8a8f98 };

export const SLOT_SHORT: Record<Slot, string> = { attack: '공', defense: '방', intellect: '지' };
export const STAT_NAMES: Record<Stat, string> = { move: '이동', attack: '공격', defense: '방어', intellect: '지력' };

/** 발판 플레이스홀더: 단색 칸 + 짧은 글자 (아이콘 그림이 오면 그림으로 바뀜) */
export const TILE_STYLE: Record<TileKind, { color: number; label: string; light?: boolean }> = {
  start: { color: 0x5fa8d3, label: '출발' },
  goal: { color: 0xf4d35e, label: '도착', light: true },
  empty: { color: 0xd9cfb8, label: '', light: true },
  deco: { color: 0xc9bfa8, label: '', light: true },
  dash3: { color: 0x90be6d, label: '+3', light: true },
  dash4: { color: 0x6a994e, label: '+4' },
  jail: { color: 0x5c5470, label: '감옥' },
  mystery: { color: 0x9b5de5, label: '?' },
  whim: { color: 0xc77dff, label: '변덕' },
  chest: { color: 0xd4a373, label: '상자', light: true },
  'attr-sword': { color: ATTR_COLORS.sword, label: '검' },
  'attr-cup': { color: ATTR_COLORS.cup, label: '성배' },
  'attr-wand': { color: ATTR_COLORS.wand, label: '지팡이' },
  'attr-disk': { color: ATTR_COLORS.disk, label: '원반', light: true },
  arena: { color: 0xe76f51, label: '결투' },
  'mana-spring': { color: 0x48cae4, label: '샘', light: true },
  'mana-trial': { color: 0x0077b6, label: '시험' },
  'gate-green': { color: 0x52b788, label: '관문' },
  'gate-yellow': { color: 0xf9c74f, label: '관문', light: true },
  'gate-blue': { color: 0x4361ee, label: '관문' },
  curse: { color: 0x3c096c, label: '저주' },
  blessing: { color: 0xffd6a5, label: '축복', light: true },
  luck: { color: 0x80ed99, label: '행운', light: true },
  misfortune: { color: 0x495057, label: '불운' },
  crossroads: { color: 0x9d0208, label: '생사' },
};

export function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

export function text(scene: Scene, x: number, y: number, value: string, size = 14, color: string = COLOR.ink, extra: Types.GameObjects.Text.TextStyle = {}): GameObjects.Text {
  // 휴대폰은 화면을 키워 보여 주므로 글자를 2배 해상도로 그려 흐려지지 않게
  return scene.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color, resolution: 2, ...extra });
}

export interface ButtonOptions {
  w?: number;
  h?: number;
  color?: number;
  hover?: number;
  size?: number;
  align?: 'left' | 'center';
  disabled?: boolean;
}

/** 단색 사각형 버튼 (컨테이너 기준 왼쪽 위) */
export function button(scene: Scene, x: number, y: number, label: string, onClick: () => void, o: ButtonOptions = {}): GameObjects.Container {
  const w = o.w ?? 200;
  const h = o.h ?? 52;
  const color = o.color ?? COLOR.button;
  const bg = scene.add.rectangle(0, 0, w, h, color).setOrigin(0).setStrokeStyle(1, COLOR.outline);
  const center = o.align === 'center';
  const t = text(scene, center ? w / 2 : 14, h / 2, label, o.size ?? 20).setOrigin(center ? 0.5 : 0, 0.5);
  fitText(t, w - (center ? 10 : 24));
  const c = scene.add.container(x, y, [bg, t]);
  if (o.disabled) return c.setAlpha(0.4);
  bg.setInteractive({ useHandCursor: true });
  bg.on('pointerover', () => bg.setFillStyle(o.hover ?? (color === COLOR.subtle ? COLOR.subtleHover : COLOR.buttonHover)));
  bg.on('pointerout', () => bg.setFillStyle(color));
  bg.on('pointerdown', onClick);
  return c;
}

/** 글자가 너비를 넘으면 조금 줄이고, 그래도 넘으면 끝을 '…'로 */
export function fitText(t: GameObjects.Text, width: number, minSize = 13): GameObjects.Text {
  let size = parseInt(String(t.style.fontSize), 10);
  while (t.width > width && size > minSize) t.setFontSize(--size);
  if (t.width <= width) return t;
  let value = t.text;
  while (value.length > 1 && t.width > width) t.setText((value = value.slice(0, -1)) + '…');
  return t;
}

/** 체스맨 이름에서 개인 이름 (예: '결투가 라겐' → '라겐') */
export function personalName(full: string): string {
  return full.split(' ').at(-1) ?? full;
}
