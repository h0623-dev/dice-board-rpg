import { GameObjects, Scene } from 'phaser';
import { FONT, fitText } from './theme';
import { visibleSpan } from './textWindow';

export interface TextInputOptions {
  placeholder?: string;
  max?: number;
  value?: string;
  password?: boolean;
  /** 엔터를 누르면 */
  onEnter?: (value: string) => void;
  /** 휴대폰 자판의 엔터 자리 (기본 보내기) */
  enter?: 'send' | 'search';
  /** 글자 크기 (기본 21) */
  size?: number;
  /** 굵은 글자 */
  bold?: boolean;
  /** 글을 칸 가운데에 */
  center?: boolean;
  /** 휴대폰 자판을 대문자로 (선물 코드 등) */
  upper?: boolean;
  /** 칸 바탕·테두리 색, 모서리 둥글기 */
  fill?: number;
  stroke?: number;
  radius?: number;
  /** 화면 읽기 도구가 읽을 이름 */
  label?: string;
}

/** 글자 입력 칸: 게임 화면에 그린 칸 + 자판을 받는 보이지 않는 입력 칸(field) */
export type TextField = GameObjects.Container & {
  field: HTMLInputElement;
  /** 위에 다른 창이 떠 있는 동안 켬: 칸은 그대로 보이지만 눌리지 않음 */
  cover(on: boolean): void;
};

const INK = '#2a1a0c';
const HINT = '#8f7a5c';
const PAD = 14;

let measureCtx: CanvasRenderingContext2D | null | undefined;

/** 글자 너비 재기 (게임 글자와 같은 글꼴) */
function measurer(font: string): (s: string) => number {
  if (measureCtx === undefined) measureCtx = document.createElement('canvas').getContext('2d');
  return (s) => {
    if (!measureCtx) return s.length * 12;
    measureCtx.font = font;
    return measureCtx.measureText(s).width;
  };
}

/** 자신과 담은 컨테이너가 모두 보이는지 */
function isShown(c: GameObjects.Container): boolean {
  for (let p: GameObjects.Container | null = c; p; p = p.parentContainer) if (!p.visible) return false;
  return true;
}

/**
 * 글자 입력 칸 (채팅·이름·방 제목·비밀번호·코드). 칸·글자·커서는 모두 게임 화면에 그림.
 * 캔버스만으로는 휴대폰 자판을 띄울 수 없어서, 보이지 않는 진짜 입력 칸을 그린 칸 위에 겹쳐
 * 누르면 자판이 뜨고, 친 글자는 매 장면마다 읽어 화면에 그림. 칸은 컨테이너 기준 왼쪽 위 (x, y).
 */
export function textInput(scene: Scene, x: number, y: number, w: number, h: number, o: TextInputOptions = {}): TextField {
  const size = o.size ?? 21;
  const weight = o.bold ? 'bold' : 'normal';
  const radius = o.radius ?? 12;
  const style = { fontFamily: FONT, fontSize: `${size}px`, fontStyle: weight, resolution: 2 };
  const c = scene.add.container(x, y) as TextField;
  const bg = scene.add.graphics();
  const hint = scene.add.text(o.center ? w / 2 : PAD, h / 2, o.placeholder ?? '', { ...style, color: HINT }).setOrigin(o.center ? 0.5 : 0, 0.5);
  fitText(hint, w - PAD * 2);
  const shown = scene.add.text(PAD, h / 2, '', { ...style, color: INK }).setOrigin(0, 0.5);
  const caret = scene.add.rectangle(PAD, h / 2, 2, Math.round(size * 1.15), 0x2a1a0c).setOrigin(0, 0.5).setVisible(false);
  // 고른 글자 표시
  const mark = scene.add.rectangle(PAD, h / 2, 1, Math.round(size * 1.3), 0xd9932e, 0.45).setOrigin(0, 0.5).setVisible(false);

  const el = document.createElement('input');
  el.type = o.password ? 'password' : 'text';
  el.maxLength = o.max ?? 200;
  el.value = o.value ?? '';
  el.autocomplete = 'off';
  el.enterKeyHint = o.enter ?? 'send';
  el.spellcheck = false;
  if (o.upper) el.autocapitalize = 'characters';
  if (o.label ?? o.placeholder) el.setAttribute('aria-label', o.label ?? o.placeholder ?? '');
  Object.assign(el.style, {
    width: `${w}px`,
    height: `${h}px`,
    boxSizing: 'border-box',
    margin: '0',
    padding: `0 ${PAD}px`,
    border: 'none',
    outline: 'none',
    background: 'transparent',
    color: 'transparent',
    caretColor: 'transparent',
    // 누른 자리로 커서가 가게 그린 글자와 같은 글꼴·크기·맞춤
    fontFamily: FONT,
    fontSize: `${size}px`,
    fontWeight: weight,
    textAlign: o.center ? 'center' : 'left',
  } satisfies Partial<CSSStyleDeclaration>);
  // 게임 단축키가 글자를 가로채지 않게
  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') o.onEnter?.(el.value);
  });
  // 완전히 투명(0)하면 아이폰이 길게 눌러 붙여넣기를 막고, Phaser는 아예 숨겨 버림
  const dom = scene.add.dom(0, 0, el).setOrigin(0).setAlpha(0.02);
  c.add([bg, mark, hint, shown, caret, dom]);
  c.setSize(w, h);
  c.field = el;
  // Phaser가 장면마다 이 값을 입력 칸에 적음
  c.cover = (on) => void (dom.pointerEvents = on ? 'none' : 'auto');

  const measure = measurer(`${weight} ${size}px ${FONT}`);
  let focused: boolean | null = null;
  let last = '';
  let start = 0;
  let blinkFrom = 0;
  const paint = (on: boolean) => {
    bg.clear();
    bg.fillStyle(o.fill ?? 0xf3e6c8, 1).fillRoundedRect(0, 0, w, h, radius);
    bg.lineStyle(on ? 3 : 2, on ? 0xd9932e : (o.stroke ?? 0x8a6a3a), 1).strokeRoundedRect(0, 0, w, h, radius);
  };
  const sync = (time = 0) => {
    if (!c.scene) return;
    // 칸이나 칸을 담은 창이 숨으면 보이지 않는 입력 칸도 눌리지 않게 (Phaser는 숨은 컨테이너 안을 고쳐 주지 않음)
    if (!isShown(c)) {
      el.style.display = 'none';
      return;
    }
    const on = document.activeElement === el;
    const v = el.value;
    const from = el.selectionStart ?? v.length;
    const to = el.selectionEnd ?? from;
    const key = `${on}|${from}|${to}|${v}`;
    if (key !== last) {
      last = key;
      blinkFrom = time;
      if (on !== focused) paint((focused = on));
      const all = o.password ? '•'.repeat(v.length) : v;
      const span = visibleSpan(measure, all, el.selectionDirection === 'backward' ? from : to, start, w - PAD * 2);
      start = span.start;
      const part = all.slice(span.start, span.end);
      const whole = span.start === 0 && span.end === all.length;
      const x0 = o.center && whole ? (w - measure(part)) / 2 : PAD;
      const at = (i: number) => x0 + measure(all.slice(span.start, Math.max(span.start, Math.min(i, span.end))));
      hint.setVisible(!v);
      shown.setText(part).setX(x0);
      caret.setX(at(to));
      mark.setVisible(on && to > from).setX(at(from));
      mark.setDisplaySize(Math.max(1, at(to) - at(from)), mark.height);
    }
    caret.setVisible(on && from === to && (time - blinkFrom) % 1000 < 560);
  };
  sync();
  scene.events.on('update', sync);
  c.once('destroy', () => scene.events.off('update', sync));
  return c;
}
