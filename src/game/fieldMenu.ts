import type { GameObjects, Scene } from 'phaser';
import type { Rect } from './layout';
import { COLOR, button, fitText, text } from './theme';

/** 누르면 메뉴가 닫히고 그 일을 함. off = 지금은 못 함 (자리는 그대로 두고 흐리게) */
export interface MenuAct {
  label: string;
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

const COLS = 3;
const PAD = 16;
const GAP = 10;
const ACT_H = 62;
const SWITCH_H = 76;
const FOOT_H = 64;
const HEAD_H = 36;

/** 메뉴 자리 [제안 2026-12-29]: 엄지가 닿는 화면 아래에 붙여 세 칸씩. 위에서부터 할 일 · 켜고 끄기 · 나가기와 닫기 */
export function menuLayout(W: number, H: number, acts: number, switches: number): { box: Rect; actHead: number; acts: Rect[]; switchHead: number; switches: Rect[]; leave: Rect; close: Rect } {
  const inner = W - 24 - PAD * 2;
  const cw = Math.floor((inner - GAP * (COLS - 1)) / COLS);
  const x0 = 12 + PAD;
  const rows = (n: number) => Math.ceil(n / COLS);
  const h = PAD + HEAD_H + rows(acts) * (ACT_H + GAP) + 6 + HEAD_H + rows(switches) * (SWITCH_H + GAP) + 10 + FOOT_H + PAD;
  const box = { x: 12, y: H - 12 - h, w: W - 24, h };
  const grid = (n: number, y: number, ch: number): Rect[] => Array.from({ length: n }, (_, i) => ({ x: x0 + (i % COLS) * (cw + GAP), y: y + Math.floor(i / COLS) * (ch + GAP), w: cw, h: ch }));
  const actHead = box.y + PAD;
  const actTop = actHead + HEAD_H;
  const switchHead = actTop + rows(acts) * (ACT_H + GAP) + 6;
  const foot = box.y + h - PAD - FOOT_H;
  const half = Math.floor((inner - GAP) / 2);
  return {
    box,
    actHead,
    acts: grid(acts, actTop, ACT_H),
    switchHead,
    switches: grid(switches, switchHead + HEAD_H, SWITCH_H),
    leave: { x: x0, y: foot, w: half, h: FOOT_H },
    close: { x: x0 + half + GAP, y: foot, w: half, h: FOOT_H },
  };
}

/** 판 메뉴 창. menu()를 다시 물어 봐서 열어 둔 사이 바뀐 것(내 차례가 옴 등)도 따라 그림 */
export function fieldMenuPanel(scene: Scene, menu: () => FieldMenu, onClose: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const c = scene.add.container(0, 0).setDepth(960);
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.35).setOrigin(0).setInteractive();
  shade.on('pointerdown', onClose);
  c.add(shade);
  const body = scene.add.container(0, 0);
  c.add(body);

  const look = (m: FieldMenu) => JSON.stringify([m.acts.map((a) => [a.label, !!a.off]), m.switches.map((s) => [s.label, s.state]), m.leave.label]);
  let drawn = '';
  const draw = (m: FieldMenu): void => {
    drawn = look(m);
    body.removeAll(true);
    const L = menuLayout(W, H, m.acts.length, m.switches.length);
    body.add(scene.add.rectangle(L.box.x, L.box.y, L.box.w, L.box.h, 0x24170e, 0.98).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
    const head = (y: number, title: string) => body.add(text(scene, L.box.x + PAD + 2, y + 12, title, 19, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    head(L.actHead, '할 일');
    m.acts.forEach((a, i) => {
      const r = L.acts[i];
      body.add(
        button(scene, r.x, r.y, a.label, () => {
          onClose();
          a.run();
        }, { w: r.w, h: r.h, size: 19, align: 'center', color: COLOR.subtle, disabled: a.off }),
      );
    });
    head(L.switchHead, '켜고 끄기');
    m.switches.forEach((s, i) => {
      const r = L.switches[i];
      const flip = () => {
        s.flip();
        if (body.active) draw(menu());
      };
      const b = button(scene, r.x, r.y, s.label, flip, { w: r.w, h: r.h, size: 19, align: 'center', color: s.on ? 0x2f7d5a : COLOR.subtle, labelY: 25 });
      b.addAt(fitText(text(scene, r.w / 2, 54, s.state, 18, s.on ? '#c8f5b0' : COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5), r.w - 16), 2);
      body.add(b);
    });
    body.add(
      button(scene, L.leave.x, L.leave.y, m.leave.label, () => {
        onClose();
        m.leave.run();
      }, { w: L.leave.w, h: L.leave.h, size: 21, align: 'center', color: 0xb23a48 }),
    );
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
