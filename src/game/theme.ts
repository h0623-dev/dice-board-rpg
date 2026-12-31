import { GameObjects, Scene, type Input, type Types } from 'phaser';
import type { Attribute, Slot, Stat, TileKind } from '../rules';
import { FONT_FAMILY } from './fonts';
import { sfx } from './sfx';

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

/**
 * 판 위 플레이어 색: 같은 편 번호(alliance)로 정함.
 * 개인전은 사람마다 번호가 달라 모두 다른 색, 팀전은 같은 편이면 같은 색 (붉은 편 = 진홍, 푸른 편 = 파랑).
 * 필드 화면이 게임을 시작할 때 usePlayerColors로 정해 둠.
 */
let playerSeats: number[] = PLAYER_COLORS.map((_, i) => i);

export function usePlayerColors(alliances: readonly number[]): void {
  playerSeats = alliances.map((a) => a % PLAYER_COLORS.length);
}

/** 판 위 플레이어의 색·무늬 번호 (무늬는 seatMark.ts) */
export function playerSeat(pid: number): number {
  return playerSeats[pid] ?? pid % PLAYER_COLORS.length;
}

export function playerColor(pid: number): number {
  return PLAYER_COLORS[playerSeat(pid)];
}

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
  size?: number;
  align?: 'left' | 'center';
  disabled?: boolean;
  /** 글자 가운데 높이. 아래에 다른 것을 더 그릴 때 (기본은 단추 한가운데) */
  labelY?: number;
  /** 손을 뗄 때 실행. 새 창·공유 창을 여는 단추용 (휴대폰 브라우저는 손을 뗄 때만 허용) */
  onRelease?: boolean;
}

/** 두 색 섞기 (t=0이면 a, 1이면 b) */
export function mix(a: number, b: number, t: number): number {
  const ch = (c: number, sh: number) => (c >> sh) & 0xff;
  const m = (sh: number) => Math.round(ch(a, sh) + (ch(b, sh) - ch(a, sh)) * t) << sh;
  return m(16) | m(8) | m(0);
}

/** 단추 바탕색: 기본(붉은 가죽) → 타이틀과 같은 주황 금빛, 수수한 단추 → 밝은 갈색, 나머지는 그 색 */
function buttonBase(color: number): number {
  if (color === COLOR.button) return 0xf0a020;
  if (color === COLOR.subtle) return 0x7a5432;
  return color;
}

/** 이것이 들어 있는 밀기 목록 (scroller.ts가 목록에 달아 둠) */
function scrollerOf(o: GameObjects.GameObject): { moved: boolean } | null {
  for (let c = o.parentContainer; c; c = c.parentContainer) {
    const s = c.getData('scroller') as { moved: boolean } | undefined;
    if (s) return s;
  }
  return null;
}

/**
 * 누름: 이 위에서 누르기 시작해 이 위에서 뗐을 때만. pointerup만 들으면, 위에 덮인 창이 누르는 순간 닫힐 때
 * 손을 떼는 순간 뒤에 있던 것이 눌림. 밀어 보는 목록(scroller.ts) 안이면 민 것은 누름으로 치지 않음.
 */
export function onPress<T extends GameObjects.GameObject>(o: T, fn: (p: Input.Pointer) => void): T {
  let pressed = false;
  // 「뒤로」 단추(backKey)가 이것을 누르면 닫히는 창으로 여기지 않게 표시
  o.setData('press', true);
  o.on('pointerdown', () => (pressed = true));
  o.on('pointerout', () => (pressed = false));
  o.on('pointerup', (p: Input.Pointer) => {
    if (!pressed) return;
    pressed = false;
    if (!scrollerOf(o)?.moved) fn(p);
  });
  return o;
}

/** 지금 손가락으로 누르면 이것이 눌리는지 (보이고, 위에 다른 창이 덮여 있지 않은지) */
export function onTop(scene: Scene, o: GameObjects.Shape): boolean {
  if (!o.input?.enabled || !scene.scene.isActive()) return false;
  const m = o.getWorldTransformMatrix();
  const at = { x: m.tx, y: m.ty } as Input.Pointer;
  const over = scene.input.hitTestPointer(at);
  return scene.input.sortGameObjects([...over], at)[0] === o;
}

/**
 * 모바일 게임풍 둥근 단추 (타이틀 화면과 같은 모양, 컨테이너 기준 왼쪽 위):
 * 진한 테두리 + 아래 그림자 + 위쪽 밝은 띠, 흰 굵은 글자. 누르면 살짝 눌려 들어감 (마우스 올리기에 기대지 않음).
 * 컨테이너 안 순서: [바탕 그림, 글자, 누름 영역] — 글자는 getAt(1)
 */
export function button(scene: Scene, x: number, y: number, label: string, onClick: () => void, o: ButtonOptions = {}): GameObjects.Container {
  const w = o.w ?? 200;
  const h = o.h ?? 52;
  const base = buttonBase(o.color ?? COLOR.button);
  const light = mix(base, 0xffffff, 0.32);
  const edge = mix(base, 0x000000, 0.66);
  const r = Math.min(18, Math.round(h * 0.32));
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.35).fillRoundedRect(1, 5, w, h, r);
  g.fillStyle(edge, 1).fillRoundedRect(-2, -2, w + 4, h + 4, r + 2);
  g.fillStyle(base, 1).fillRoundedRect(1, 1, w - 2, h - 2, r);
  g.fillStyle(light, 1).fillRoundedRect(4, 4, w - 8, Math.round(h * 0.4), { tl: r - 3, tr: r - 3, bl: 6, br: 6 });
  g.lineStyle(2, 0xffffff, 0.3).strokeRoundedRect(3, 3, w - 6, h - 6, Math.max(2, r - 2));
  const center = o.align === 'center';
  const ly = o.labelY ?? h / 2 + 1;
  const t = text(scene, center ? w / 2 : 18, ly, label, o.size ?? 20, '#ffffff', { fontStyle: '800', stroke: hex(edge), strokeThickness: 4 }).setOrigin(center ? 0.5 : 0, 0.5);
  fitText(t, w - (center ? 16 : 30));
  const hit = scene.add.rectangle(0, 0, w, h, 0x000000, 0).setOrigin(0);
  const c = scene.add.container(x, y, [g, t, hit]);
  if (o.disabled) return c.setAlpha(0.4);
  hit.setInteractive({ useHandCursor: true });
  const up = () => {
    g.y = 0;
    t.y = ly;
  };
  // 밀어 보는 목록 안의 단추는 손을 뗄 때 (단추 위에서 밀기 시작해도 눌리지 않게)
  let late = false;
  hit.on('pointerdown', () => {
    g.y = 2;
    t.y = ly + 2;
    scene.time.delayedCall(110, up);
    late = !!o.onRelease || !!scrollerOf(hit);
    if (late) return;
    sfx.tap(scene, h >= 60);
    onClick();
  });
  onPress(hit, () => {
    if (!late) return;
    sfx.tap(scene, h >= 60);
    onClick();
  });
  hit.on('pointerout', up);
  return c;
}

/**
 * 켬끔 단추: 알약 모양 홈 안에서 동그란 손잡이가 오른쪽(켬)·왼쪽(끔). 색만으로 나누지 않게 글자도 함께.
 * area가 있으면 그 네모 어디를 눌러도 바뀜 (설정 한 줄 전체). x·y는 홈의 왼쪽 위 (92×46)
 */
export function toggle(scene: Scene, x: number, y: number, on: boolean, change: () => void, area?: { x: number; y: number; w: number; h: number }): GameObjects.Container {
  const [w, h] = [92, 46];
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.55).fillRoundedRect(-3, -3, w + 6, h + 6, h / 2 + 3);
  g.fillStyle(on ? 0x2f9a62 : 0x4a3a2c, 1).fillRoundedRect(0, 0, w, h, h / 2);
  g.fillStyle(0xffffff, on ? 0.2 : 0.08).fillRoundedRect(4, 3, w - 8, h * 0.42, h * 0.2);
  const kx = on ? w - h / 2 : h / 2;
  g.fillStyle(0x000000, 0.35).fillCircle(kx, h / 2 + 3, h / 2 - 4);
  g.fillStyle(on ? 0xfff3cf : 0xc9b79c, 1).fillCircle(kx, h / 2, h / 2 - 4);
  const t = text(scene, on ? (w - h) / 2 + 4 : w - (w - h) / 2 - 4, h / 2, on ? '켬' : '끔', 18, on ? '#ffffff' : '#d8c8b0', { fontStyle: '800' }).setOrigin(0.5);
  const at = area ?? { x: x - 8, y: y - 8, w: w + 16, h: h + 16 };
  const hit = scene.add.rectangle(at.x - x, at.y - y, at.w, at.h, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
  onPress(hit, () => {
    change();
    sfx.flip(scene, !on);
  });
  return scene.add.container(x, y, [hit, g, t]);
}

/** 작은 주황 이름표 (굴리기 북 아래 등, 단추와 같은 느낌). 가운데 기준 [바탕, 글자] */
export function pillLabel(scene: Scene, x: number, y: number, label: string, size = 18): [GameObjects.Graphics, GameObjects.Text] {
  const t = text(scene, x, y, label, size, '#ffffff', { fontStyle: '800', stroke: '#5a2800', strokeThickness: 4 }).setOrigin(0.5);
  const [w, h] = [t.width + size * 1.2, size + 14];
  const g = scene.add.graphics();
  g.fillStyle(0x5a2800, 1).fillRoundedRect(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, h / 2 + 2);
  g.fillStyle(0xf0a020, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
  g.fillStyle(0xffd257, 1).fillRoundedRect(x - w / 2 + 3, y - h / 2 + 2, w - 6, h * 0.42, { tl: h / 2 - 3, tr: h / 2 - 3, bl: 4, br: 4 });
  return [g, t];
}

/** 글자가 너비를 넘으면 조금 줄이고, 그래도 넘으면 끝을 '…'로 */
export function fitText(t: GameObjects.Text, width: number, minSize = 13): GameObjects.Text {
  if (t.width <= width) return t;
  let size = parseInt(String(t.style.fontSize), 10);
  // 줄일 크기를 먼저 재고 한 번만 다시 그림 (크기를 하나씩 내리며 그리면 글자 많은 화면이 늦게 열림)
  const st = t.style as unknown as { fontStyle: string; fontFamily: string; strokeThickness: number };
  const ctx = t.context;
  const wide = (value: string, at: number): number => {
    ctx.font = `${st.fontStyle} ${at}px ${st.fontFamily}`;
    return Math.ceil(Math.max(...value.split('\n').map((l) => ctx.measureText(l).width)) + st.strokeThickness);
  };
  const from = size;
  while (size > minSize && wide(t.text, size) > width) size--;
  if (size !== from) t.setFontSize(size);
  while (t.width > width && size > minSize) t.setFontSize(--size);
  if (t.width <= width) return t;
  let n = t.text.length;
  while (n > 1 && wide(`${t.text.slice(0, n)}…`, size) > width) n--;
  return t.setText(`${t.text.slice(0, n)}…`);
}

/** 체스맨 이름에서 개인 이름 (예: '검은 결투가 라겐' → '라겐') */
/** 마지막 낱말만으로는 누군지 알기 어려운 이름 (마물 등) */
const SHORT_NAMES: Record<string, string> = { '종탑의 석상 괴물': '석상 괴물', '그을린 손': '그을린 손' };

export function personalName(full: string): string {
  return SHORT_NAMES[full] ?? full.split(' ').at(-1) ?? full;
}
