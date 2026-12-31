import type { GameObjects, Scene } from 'phaser';
import { panelAt } from './panel';
import { Scroller } from './scroller';
import { COLOR, button, fitText, text } from './theme';

// 창 하나 [제안 2026-12-31]: 머리(제목·한 줄 설명·닫기), 내용(길면 밀어서 봄), 아래 단추 줄까지 같은 모양.
// 바깥을 누르거나 휴대폰 「뒤로」를 누르면 닫힘 (backKey.ts가 어두운 막을 찾아 누름)

const SIDE = 16;
const PAD = 28;
const HEAD_H = 92;
const FOOT_H = 92;

export interface WindowOptions {
  title: string;
  /** 제목 아래 한 줄 */
  note?: string;
  /** 제목 앞에 놓을 표식. 높이의 가운데가 y=0이 되게, 너비는 leadW */
  lead?: (x: number, y: number) => GameObjects.GameObject;
  leadW?: number;
  /** 내용을 그림: put으로 넣고(왼쪽 위가 0,0), 내용의 높이를 돌려줌 */
  build: (put: <T extends GameObjects.GameObject | GameObjects.GameObject[]>(o: T) => T, width: number) => number;
  /** 아래 단추 줄 (없으면 줄도 없음). 누르면 창을 닫고 일을 함. stay면 닫지 않음 */
  foot?: { label: string; run: () => void; color?: number; stay?: boolean }[];
  /** 처음에 보일 자리 */
  from?: 'top' | 'bottom';
  rim?: number;
  depth?: number;
  onClose?: () => void;
}

export interface GameWindow {
  root: GameObjects.Container;
  /** 내용이 화면에서 차지하는 자리 */
  view: { x: number; y: number; w: number; h: number };
  close: () => void;
}

export function openWindow(scene: Scene, o: WindowOptions): GameWindow {
  const { width: W, height: H } = scene.scale;
  const depth = o.depth ?? 970;
  const inner = W - SIDE * 2 - PAD * 2;
  const x0 = SIDE + PAD;
  const body = scene.add.container(0, 0);
  const long = o.build((item) => (body.add(item as GameObjects.GameObject), item), inner);
  const foot = o.foot?.length ? FOOT_H : 30;
  const viewH = Math.min(long, H - 24 - HEAD_H - foot);
  const h = HEAD_H + viewH + foot;
  const top = Math.floor((H - h) / 2);
  const viewY = top + HEAD_H;

  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.62).setOrigin(0).setInteractive();
  const root = scene.add.container(0, 0, [shade, panelAt(scene, SIDE, top, W - SIDE * 2, h, { rim: o.rim }), body.setPosition(x0, viewY)]).setDepth(depth);
  const close = (): void => {
    if (!root.active) return;
    root.destroy();
    o.onClose?.();
  };
  shade.on('pointerdown', close);

  if (long > viewH) {
    const shape = scene.make.graphics({}, false).fillRect(0, viewY, W, viewH);
    body.setMask(shape.createGeometryMask());
    root.once('destroy', () => shape.destroy());
    const s = new Scroller(scene, body, { top: viewY, bottom: viewY + viewH, base: viewY, depth: depth + 1 });
    s.resize(long - viewH);
    if (o.from === 'bottom') s.set(long - viewH);
    // 밀려 올라간 것이 머리와 아래 단추 줄 자리에서 눌리지 않게
    root.add([scene.add.rectangle(SIDE, top, W - SIDE * 2, HEAD_H, 0x000000, 0).setOrigin(0).setInteractive(), scene.add.rectangle(SIDE, viewY + viewH, W - SIDE * 2, foot, 0x000000, 0).setOrigin(0).setInteractive()]);
    root.add(scene.add.rectangle(x0, viewY - 3, inner, 2, COLOR.brass, 0.45).setOrigin(0));
    root.add(scene.add.rectangle(x0, viewY + viewH + 1, inner, 2, COLOR.brass, 0.45).setOrigin(0));
  }

  const cy = top + (o.note ? 36 : 48);
  const tx = x0 + (o.lead ? (o.leadW ?? 26) + 12 : 0);
  if (o.lead) root.add(o.lead(x0, cy));
  root.add(fitText(text(scene, tx, cy, o.title, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), W - SIDE - 132 - tx));
  if (o.note) root.add(fitText(text(scene, x0, top + 68, o.note, 18, COLOR.muted).setOrigin(0, 0.5), W - SIDE - 132 - x0));
  root.add(button(scene, W - SIDE - 122, top + 20, '닫기', close, { w: 100, h: 54, size: 19, align: 'center', color: COLOR.subtle }));

  if (o.foot?.length) {
    const bw = (inner - 12 * (o.foot.length - 1)) / o.foot.length;
    o.foot.forEach((f, i) =>
      root.add(
        button(scene, x0 + i * (bw + 12), viewY + viewH + 14, f.label, () => {
          if (!f.stay) close();
          f.run();
        }, { w: bw, h: 60, size: 20, align: 'center', color: f.color ?? COLOR.button }),
      ),
    );
  }
  return { root, view: { x: x0, y: viewY, w: inner, h: viewH }, close };
}
