import type { GameObjects, Scene } from 'phaser';
import type { Rect } from './layout';
import { panelAt } from './panel';
import { COLOR, button, fitText, text } from './theme';

/** 누르면 메뉴가 닫히고 그 일을 함. off = 지금은 못 함 (자리는 그대로 두고 흐리게) */
export interface MenuAct {
  label: string;
  /** 이름 아래 한 줄: 무엇을 하는지 */
  hint?: string;
  run: () => void;
  off?: boolean;
}

/** 켜고 끄는 것: 지금 상태를 단추에 적고, 눌러도 메뉴가 닫히지 않음 */
export interface MenuSwitch {
  label: string;
  state: string;
  on?: boolean;
  flip: () => void;
}

export interface FieldMenu {
  acts: MenuAct[];
  switches: MenuSwitch[];
  leave: MenuAct;
}

export const MENU_TABS = ['할 일', '설정'] as const;
const COLS = 2;
const PAD = 26;
const GAP = 12;
const CELL_H = 78;
const TAB_H = 62;
const FOOT_H = 68;

/**
 * 메뉴 자리 [제안 2026-12-29, 2026-12-31 두 쪽으로 나눔]: 엄지가 닿는 화면 아래에 붙임.
 * 위에서부터 쪽 이름(할 일·설정), 두 칸씩, 나가기와 닫기. 쪽을 바꿔도 창 크기는 그대로
 */
export function menuLayout(W: number, H: number, acts: number, switches: number): { box: Rect; tabs: Rect[]; acts: Rect[]; switches: Rect[]; leave: Rect; close: Rect } {
  const inner = W - 24 - PAD * 2;
  const cw = Math.floor((inner - GAP * (COLS - 1)) / COLS);
  const x0 = 12 + PAD;
  const rows = Math.ceil(Math.max(acts, switches) / COLS);
  const h = PAD + TAB_H + 18 + rows * (CELL_H + GAP) + 8 + FOOT_H + PAD;
  const box = { x: 12, y: H - 16 - h, w: W - 24, h };
  const top = box.y + PAD + TAB_H + 18;
  const grid = (n: number): Rect[] => Array.from({ length: n }, (_, i) => ({ x: x0 + (i % COLS) * (cw + GAP), y: top + Math.floor(i / COLS) * (CELL_H + GAP), w: cw, h: CELL_H }));
  const foot = box.y + h - PAD - FOOT_H;
  const pair = (y: number, ph: number): Rect[] => [0, 1].map((i) => ({ x: x0 + i * (cw + GAP), y, w: cw, h: ph }));
  const [leave, close] = pair(foot, FOOT_H);
  return { box, tabs: pair(box.y + PAD, TAB_H), acts: grid(acts), switches: grid(switches), leave, close };
}

/** 마지막으로 보던 쪽 (한 번 켜 둔 동안) */
let tab = 0;

/** 판 메뉴 창. menu()를 다시 물어 봐서 열어 둔 사이 바뀐 것(내 차례가 옴 등)도 따라 그림 */
export function fieldMenuPanel(scene: Scene, menu: () => FieldMenu, onClose: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const c = scene.add.container(0, 0).setDepth(960);
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setInteractive();
  shade.on('pointerdown', onClose);
  const body = scene.add.container(0, 0);
  c.add([shade, body]);

  const look = (m: FieldMenu) => JSON.stringify([m.acts.map((a) => [a.label, !!a.off]), m.switches.map((s) => [s.label, s.state]), m.leave.label]);
  let drawn = '';
  const draw = (m: FieldMenu): void => {
    drawn = look(m);
    body.removeAll(true);
    const L = menuLayout(W, H, m.acts.length, m.switches.length);
    body.add(panelAt(scene, L.box.x, L.box.y, L.box.w, L.box.h));
    MENU_TABS.forEach((name, i) => {
      const r = L.tabs[i];
      body.add(button(scene, r.x, r.y, name, () => i !== tab && ((tab = i), draw(menu())), { w: r.w, h: r.h, size: 22, align: 'center', color: i === tab ? COLOR.button : COLOR.subtle }));
    });
    /** 이름과 그 아래 한 줄 */
    const cell = (r: Rect, label: string, line: string | undefined, run: () => void, o: { color: number; tone: string; off?: boolean }): void => {
      const b = button(scene, r.x, r.y, label, run, { w: r.w, h: r.h, size: 20, align: 'center', color: o.color, disabled: o.off, labelY: line ? 28 : undefined });
      if (line) b.addAt(fitText(text(scene, r.w / 2, 56, line, 17, o.tone).setOrigin(0.5), r.w - 20), 2);
      body.add(b);
    };
    if (tab === 0)
      m.acts.forEach((a, i) => {
        const go = (): void => {
          onClose();
          a.run();
        };
        cell(L.acts[i], a.label, a.hint, go, { color: COLOR.subtle, tone: '#f0dcb8', off: a.off });
      });
    else
      m.switches.forEach((s, i) => {
        const flip = (): void => {
          s.flip();
          if (body.active) draw(menu());
        };
        cell(L.switches[i], s.label, s.state, flip, { color: s.on ? 0x2f7d5a : COLOR.subtle, tone: s.on ? '#d6ffc4' : COLOR.gold });
      });
    const leave = (): void => {
      onClose();
      m.leave.run();
    };
    body.add(button(scene, L.leave.x, L.leave.y, m.leave.label, leave, { w: L.leave.w, h: L.leave.h, size: 21, align: 'center', color: 0xb23a48 }));
    body.add(button(scene, L.close.x, L.close.y, '닫기', onClose, { w: L.close.w, h: L.close.h, size: 21, align: 'center' }));
  };
  draw(menu());

  const watch = scene.time.addEvent({
    delay: 300,
    loop: true,
    callback: () => {
      const m = menu();
      if (look(m) !== drawn) draw(m);
    },
  });
  c.once('destroy', () => watch.remove());
  return c;
}
