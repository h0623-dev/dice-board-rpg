import { GameObjects, Scene, type Types } from 'phaser';
import type { Attribute, Slot, Stat, TileKind } from '../rules';
import { FONT_FAMILY } from './fonts';

export const FONT = FONT_FAMILY;

/** 테마 A안 「등불 전쟁 연대기」: 짙은 가죽 + 바랜 양피지 + 놋쇠 (docs/game-design.md 18절) */
export const COLOR = {
  bg: 0x1c130c,
  /** 가죽 */
  panel: 0x3b2618,
  panelDark: 0x24170e,
  line: 0x8a6a3a,
  outline: 0x140c06,
  /** 붉은 가죽 단추 (주 행동) */
  button: 0x8c2f24,
  buttonHover: 0xa63a2d,
  /** 갈색 가죽 단추 */
  subtle: 0x5a3a22,
  subtleHover: 0x6e4a2c,
  ink: '#f6ecd6',
  muted: '#cdb68c',
  gold: '#e9c46a',
  goldN: 0xe9c46a,
  brass: 0xc9a24a,
  /** 양피지와 그 위 글자 */
  paper: 0xe8d9b5,
  paperDark: 0xd8c497,
  paperInk: '#3a2414',
  paperMuted: '#6e5236',
  paperAccent: '#8c2f24',
};

/** 자리별 깃발 색: 0~3번은 네 등불 기사단(검 진홍 · 성배 파랑 · 지팡이 초록 · 원반 금색), 4~7번은 그 밖의 깃발 */
export const PLAYER_COLORS = [0xc8373a, 0x2f6fd6, 0x3c9a4a, 0xd8a531, 0x7b4bb5, 0x1f8a8a, 0xd9772b, 0x8a8f98];

/** art/STYLE_GUIDE.md 3절 속성 색 */
export const ATTR_COLORS: Record<Attribute, number> = { sword: 0xc8373a, cup: 0x2f6fd6, wand: 0x3c9a4a, disk: 0xd8a531, none: 0x8a8f98 };

export const SLOT_SHORT: Record<Slot, string> = { attack: '공', defense: '방', intellect: '지' };
export const STAT_NAMES: Record<Stat, string> = { move: '이동', attack: '공격', defense: '방어', intellect: '지력' };

/** 발판 플레이스홀더: 단색 칸 + 짧은 글자 (아이콘 그림이 오면 그림으로 바뀜) */
export const TILE_STYLE: Record<TileKind, { color: number; label: string; light?: boolean }> = {
  start: { color: 0x5fa8d3, label: '출발' },
  goal: { color: 0xf4d35e, label: '등불탑', light: true },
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
  // 가죽 띠 단추: 놋쇠 테두리, 넓으면 양쪽 끝에 놋쇠 버클
  const bg = scene.add.rectangle(0, 0, w, h, color).setOrigin(0).setStrokeStyle(2, COLOR.brass);
  const parts: GameObjects.GameObject[] = [bg, scene.add.rectangle(3, h - 5, w - 6, 3, 0x000000, 0.22).setOrigin(0)];
  const buckles = w >= 150;
  if (buckles) for (const bx of [7, w - 17]) parts.push(scene.add.rectangle(bx, h / 2 - 9, 10, 18).setOrigin(0).setStrokeStyle(3, COLOR.brass));
  const center = o.align === 'center';
  const pad = buckles ? 24 : 14;
  const t = text(scene, center ? w / 2 : pad, h / 2, label, o.size ?? 20, COLOR.ink, { stroke: '#1a0e06', strokeThickness: 3 }).setOrigin(center ? 0.5 : 0, 0.5);
  fitText(t, w - (center ? (buckles ? 44 : 10) : pad + 10));
  parts.push(t);
  const c = scene.add.container(x, y, parts);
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

/** 체스맨 이름에서 개인 이름 (예: '검은 결투가 라겐' → '라겐') */
export function personalName(full: string): string {
  return full.split(' ').at(-1) ?? full;
}
