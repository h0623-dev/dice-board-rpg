import type { GameObjects, Scene } from 'phaser';
import { MEET_MAX, meetSlots } from '../net/meet';
import type { MeetView } from '../net/protocol';
import { isNow, mainMeet, meetName } from './meet';
import { COLOR, button, fitText, text } from './theme';

const COLS = 4;
const CELL_H = 62;
const GAP = 8;

export interface MeetPanelOptions {
  meets: readonly MeetView[];
  /** 이름을 볼 시간 (비우면 먼저 보여 줄 모임) */
  picked: number | null;
  toggle: (at: number, on: boolean) => void;
  share: (m: MeetView) => void;
  close: () => void;
}

/** 모임 시간 창 [제안 2026-12-30]: 앞으로 24시간을 칸으로. 누르면 약속, 다시 누르면 거둠 */
export function meetPanel(scene: Scene, o: MeetPanelOptions): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const now = Date.now();
  const slots = meetSlots(now);
  const rows = Math.ceil(slots.length / COLS);
  const boxH = 112 + rows * (CELL_H + GAP) + 164;
  const top = Math.round((H - boxH) / 2);
  const c = scene.add.container(0, 0).setDepth(100);
  c.add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.66).setOrigin(0).setInteractive().on('pointerdown', o.close));
  c.add(scene.add.rectangle(14, top, W - 28, boxH, COLOR.panelDark).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
  c.add(text(scene, 34, top + 36, '모임 시간', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 12, '닫기', o.close, { w: 104, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  c.add(fitText(text(scene, 34, top + 82, `올 수 있는 시간을 눌러 두세요. 모두에게 보여요 (${MEET_MAX}개까지)`, 18, COLOR.ink).setOrigin(0, 0.5), W - 68));

  const cw = (W - 68 - GAP * (COLS - 1)) / COLS;
  slots.forEach((at, i) => {
    const x = 34 + (i % COLS) * (cw + GAP);
    const y = top + 108 + Math.floor(i / COLS) * (CELL_H + GAP);
    const m = o.meets.find((v) => v.at === at);
    const mine = !!m?.mine;
    const color = mine ? 0x8a5a1c : m ? 0x1f5a6a : COLOR.subtle;
    c.add(button(scene, x, y, isNow({ at }, now) ? '지금' : meetName(at, now), () => o.toggle(at, !mine), { w: cw, h: CELL_H, size: 18, align: 'center', color, labelY: m ? 21 : undefined }));
    if (m) c.add(fitText(text(scene, x + cw / 2, y + 45, mine ? (m.count > 1 ? `나 포함 ${m.count}명` : '나') : `${m.count}명`, 17, mine ? '#ffe08a' : '#bfe8ff', { fontStyle: 'bold' }).setOrigin(0.5), cw - 12));
  });

  const by = top + 108 + rows * (CELL_H + GAP);
  const shown = (o.picked === null ? undefined : o.meets.find((m) => m.at === o.picked)) ?? mainMeet(o.meets, now);
  const more = shown ? shown.count - shown.names.length : 0;
  const line = shown ? `${isNow(shown, now) ? '지금' : meetName(shown.at, now)} · ${shown.names.join(', ')}${more > 0 ? ` 외 ${more}명` : ''}` : '아직 아무도 고르지 않았어요. 먼저 정해 보세요';
  c.add(fitText(text(scene, W / 2, by + 20, line, 18, shown ? COLOR.gold : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5), W - 68));
  c.add(fitText(text(scene, W / 2, by + 48, '게임을 열어 두면 그 시간에 알려 드려요. 지난 약속은 저절로 지워져요', 17, COLOR.muted).setOrigin(0.5), W - 68));
  c.add(button(scene, 34, by + 70, shown ? '이 시간 친구에게 알리기 ↗' : '시간을 고르면 친구에게 알릴 수 있어요', () => shown && o.share(shown), { w: W - 68, h: 62, size: 20, align: 'center', color: 0x1f5a6a, onRelease: true, disabled: !shown }));
  return c;
}
