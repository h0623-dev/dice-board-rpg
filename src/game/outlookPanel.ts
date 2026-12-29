import type { GameObjects, Scene } from 'phaser';
import { OUTLOOK_NOW, OUTLOOK_PASSES, outlookPercent, type Action, type GameConfig } from '../rules';
import { runOutlook } from './outlookRun';
import { drawSeatShape, seatBadge } from './seatMark';
import { COLOR, button, fitText, onPress, playerColor, playerSeat, text } from './theme';

const LEFT = 40;
const HEAD = 128;
const ROW = 48;
const GRAPH_H = 236;

export interface OutlookPanelOptions {
  config: GameConfig;
  /** 지금까지 둔 수 */
  actions: readonly Action[];
  /** 손패를 아는 사람 (지금 이 기기로 하는 사람). 구경·다시보기는 null */
  keep: number | null;
  people: readonly { id: number; name: string; alliance: number }[];
  /** 판이 끝났는지 (마지막 장면은 결과) */
  over: boolean;
  depth: number;
  /** 고른 장면부터 다시보기. 없으면 단추를 내지 않음 */
  onWatch: ((at: number) => void) | null;
}

/**
 * 판세 창 [제안 2026-12-29]: 고른 장면(처음에는 지금)의 1위 확률 막대와, 판 시작부터의 흐름 선.
 * 열자마자 보여 주고, 돌려 본 판이 쌓일 때마다 고쳐 그림. 그래프를 누르면 그 장면을 고름.
 */
export function outlookPanel(scene: Scene, o: OutlookPanelOptions): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  // 팀전은 같은 편이 함께 이기므로 한 줄로
  const sides = [...new Set(o.people.map((p) => p.alliance))].map((a) => o.people.filter((p) => p.alliance === a));
  const h = HEAD + 44 + sides.length * ROW + 24 + GRAPH_H + 44 + 68 + (o.onWatch ? 88 : 10);
  const top = Math.max(12, Math.floor((H - h) / 2));
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(16, top, W - 32, h, 0x24170e).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(o.depth);
  const close = () => c.destroy();
  shade.on('pointerdown', close);
  c.add(text(scene, LEFT, top + 38, '판세', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  c.add(text(scene, LEFT, top + 70, '여기서부터 끝까지 봇끼리 여러 번 돌려 본 1위 확률이에요.\n상대 손패와 앞으로 나올 주사위는 모르는 것으로 셈해요.', 18, COLOR.ink, { lineSpacing: 5 }));

  // 고른 장면의 막대
  let y = top + HEAD + 22;
  const label = text(scene, LEFT, y, '', 22, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5);
  const note = text(scene, W - LEFT, y, '', 17, COLOR.muted).setOrigin(1, 0.5);
  c.add([label, note]);
  y += 22;
  const barX = LEFT + 216;
  const barW = inner - 216 - 104;
  const rows = sides.map((side, i) => {
    const cy = y + i * ROW + ROW / 2;
    side.forEach((p, k) => c.add(seatBadge(scene, LEFT + k * 24, cy, 20, p.id)));
    const nx = LEFT + side.length * 24 + 6;
    c.add(fitText(text(scene, nx, cy, side.map((p) => p.name).join(' · '), 19, COLOR.ink, { fontStyle: side.some((p) => p.id === o.keep) ? 'bold' : 'normal' }).setOrigin(0, 0.5), barX - 10 - nx));
    c.add(scene.add.rectangle(barX, cy - 11, barW, 22, 0x000000, 0.45).setOrigin(0));
    const bar = scene.add.rectangle(barX, cy - 11, 1, 22, playerColor(side[0].id)).setOrigin(0).setVisible(false);
    const pct = text(scene, W - LEFT, cy, '', 21, COLOR.ink, { fontStyle: '900' }).setOrigin(1, 0.5);
    c.add([bar, pct]);
    return { bar, pct };
  });
  y += sides.length * ROW + 24;

  // 흐름 그래프
  const [gx, gy, gw] = [LEFT + 52, y, inner - 66];
  const g = scene.add.graphics();
  c.add(g);
  for (const [v, t] of [[1, '100%'], [0.5, '50%'], [0, '0%']] as const) c.add(text(scene, gx - 10, gy + GRAPH_H * (1 - v), t, 16, COLOR.muted).setOrigin(1, 0.5));
  c.add(text(scene, gx, gy + GRAPH_H + 20, '판 시작', 16, COLOR.muted).setOrigin(0, 0.5));
  c.add(text(scene, gx + gw, gy + GRAPH_H + 20, o.over ? '판 끝' : '지금', 16, COLOR.muted).setOrigin(1, 0.5));
  y += GRAPH_H + 44;
  const swing = text(scene, W / 2, y + 16, '', 19, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
  const state = text(scene, W / 2, y + 46, '', 17, COLOR.muted).setOrigin(0.5);
  c.add([swing, state]);
  const footY = y + 68;
  let foot: GameObjects.Container | null = null;

  let sel = 0;
  let drawn = 0;
  let closed = false;
  const step = () => {
    // 결과가 자주 모여도 화면은 1초에 다섯 번까지만 고쳐 그림
    const now = performance.now();
    if (closed || (!run.outlook.done && now - drawn < 200)) return;
    drawn = now;
    draw();
  };
  const run = runOutlook(o.config, o.actions, o.keep, step);
  c.once('destroy', () => {
    closed = true;
    run.stop();
  });
  const { points, outlook } = run;
  const last = points.length - 1;
  sel = last;
  const px = (i: number) => (last ? gx + (i / last) * gw : gx + gw);
  const named = (i: number) => (i === last ? (o.over ? '판이 끝났을 때' : `지금 · ${points[i].turn}턴`) : i === 0 ? '판 시작' : `${points[i].turn}턴`);

  const draw = (): void => {
    const rates = outlook.rates(sel);
    const over = o.over && sel === last;
    label.setText(named(sel));
    note.setText(points.length > 2 ? '그래프를 누르면 그때로' : '');
    rows.forEach(({ bar, pct }, i) => {
      const r = rates?.[sides[i][0].id];
      pct.setText(r === undefined ? '…' : outlookPercent(r, over));
      bar.setVisible(!!r).setSize(Math.max(2, barW * (r ?? 0)), 22);
    });
    g.clear();
    g.lineStyle(1, 0xffffff, 0.15);
    for (let k = 0; k <= 4; k++) g.lineBetween(gx, gy + (GRAPH_H * k) / 4, gx + gw, gy + (GRAPH_H * k) / 4);
    g.lineStyle(3, 0xffffff, 0.45);
    if (last) g.lineBetween(px(sel), gy, px(sel), gy + GRAPH_H);
    sides.forEach((side, i) => {
      const id = side[0].id;
      const off = (i - (sides.length - 1) / 2) * 1.5;
      const dots = points.flatMap((_, k) => {
        const r = outlook.rates(k);
        return r ? [{ x: px(k), y: gy + GRAPH_H * (1 - r[id]) + off }] : [];
      });
      g.lineStyle(side.some((p) => p.id === o.keep) ? 5 : 3, playerColor(id), 1);
      g.beginPath();
      dots.forEach((d, k) => (k ? g.lineTo(d.x, d.y) : g.moveTo(d.x, d.y)));
      g.strokePath();
      const end = dots[dots.length - 1];
      if (end) drawSeatShape(g, playerSeat(id), end.x, end.y, 8, playerColor(id));
    });
    const s = outlook.swing(o.over ? last - 1 : last);
    if (s) {
      const side = sides.find((x) => x.some((p) => p.id === s.player))!;
      fitText(swing.setFontSize(19).setText(`${points[s.point - 1].turn}~${points[s.point].turn}턴에 ${side.map((p) => p.name).join(' · ')} ${outlookPercent(s.from)} → ${outlookPercent(s.to)}`), inner);
    } else swing.setText(outlook.done && last > 2 ? '한 번에 크게 뒤집힌 때는 없었어요' : '');
    state.setText(outlook.done ? `장면마다 ${last ? `${OUTLOOK_PASSES[OUTLOOK_PASSES.length - 1]}~` : ''}${OUTLOOK_NOW}판씩 돌려 본 어림값이에요` : `셈하는 중 ${Math.floor(outlook.progress * 100)}% · 볼수록 정확해져요`);
  };

  const pick = (i: number): void => {
    sel = i;
    foot?.destroy();
    foot = null;
    if (o.onWatch && i !== last) {
      foot = button(scene, W / 2 - 170, footY, `${named(i)}부터 다시보기 ▶`, () => o.onWatch!(points[i].at), { w: 340, h: 62, size: 21, align: 'center' });
      c.add(foot);
    }
    draw();
  };
  if (last) c.add(onPress(scene.add.rectangle(gx - 20, gy - 10, gw + 40, GRAPH_H + 20, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true }), (p) => pick(Math.max(0, Math.min(last, Math.round(((p.x - gx) / gw) * last))))));
  pick(last);
  return c;
}
