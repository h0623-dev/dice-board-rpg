import type { GameObjects, Scene } from 'phaser';
import { chessman, lookBack, lookBackName, mapKeyName, monthKey, monthsOf, periodsOf, type LookBack } from '../rules';
import { assetId } from './assets';
import { leather, parchment, ribbon, studs } from './chrome';
import { chessmanFace, chessmanPortrait, coverImage } from './portrait';
import { loadSave } from './save';
import { sendImageButton } from './sharePanel';
import { ATTR_COLORS, COLOR, button, fitText, onPress, text } from './theme';

/**
 * 돌아보기 [제안 2026-12-30]: 한 달 또는 한 해 동안 둔 판을 책장처럼 다섯 장으로 보여 줌.
 * 마지막 장은 보낼 수 있는 그림. 셈은 src/rules/months.ts
 */
const SITE = 'h0623-dev.github.io/dice-board-rpg';
const INK = '#2f1c0c';
const DIM = '#765632';
const RED = '#8c2f24';
const REDN = 0x8c2f24;
/** 종이 한 장 크기 */
const PW = 664;
const PH = 840;
/** 보낼 그림 크기. 파일은 1.5배 */
const CW = 720;
const CH = 900;
const SCALE = 1.5;
const PAGES = 5;

type Add = (...o: GameObjects.GameObject[]) => void;

/** 연대기 단추 글. 아직 둔 판이 없으면 null */
export function lookBackLine(now = new Date()): string | null {
  const months = monthsOf(loadSave());
  const l = lookBack(months, monthKey(now)) ?? lookBack(months, periodsOf(months).months.at(-1) ?? '');
  return l ? `돌아보기 · ${l.label} ${l.games}판 · ${lookBackName(l).name}` : null;
}

/** 해: 달마다 둔 판 막대 열둘. 가장 많이 둔 달만 진하게 */
function yearBars(scene: Scene, add: Add, l: LookBack, x: number, y: number, w: number, h: number, ink: string, dim: string, bar: number): void {
  const most = Math.max(...l.chart, 1);
  const cw = w / 12;
  l.chart.forEach((n, i) => {
    const cx = x + cw * (i + 0.5);
    const tall = n ? Math.max(6, (h - 54) * (n / most)) : 3;
    add(scene.add.rectangle(cx, y + h - 28, cw - 12, tall, bar, n === most ? 1 : n ? 0.5 : 0.25).setOrigin(0.5, 1));
    if (n) add(fitText(text(scene, cx, y + h - 28 - tall - 13, `${n}`, 17, n === most ? ink : dim, { fontStyle: 'bold' }).setOrigin(0.5), cw));
    add(text(scene, cx, y + h - 12, `${i + 1}`, 17, dim).setOrigin(0.5));
  });
}

/** 달: 날마다 한 칸, 둔 날은 등불이 켜짐 */
function monthDays(scene: Scene, add: Add, l: LookBack, x: number, y: number, w: number, h: number, dim: string, lit: number): void {
  const first = (new Date(Number(l.period.slice(0, 4)), Number(l.period.slice(5)) - 1, 1).getDay() + 6) % 7;
  const rows = Math.ceil((first + l.chart.length) / 7);
  const head = 26;
  const [cw, ch] = [w / 7, (h - head) / rows];
  [...'월화수목금토일'].forEach((d, i) => add(text(scene, x + cw * (i + 0.5), y + head / 2, d, 16, dim, { fontStyle: 'bold' }).setOrigin(0.5)));
  const r = Math.min(cw, ch) / 2 - 4;
  l.chart.forEach((on, i) => {
    const at = first + i;
    const [cx, cy] = [x + cw * ((at % 7) + 0.5), y + head + ch * (Math.floor(at / 7) + 0.5)];
    if (on) add(scene.add.circle(cx, cy, r, lit).setStrokeStyle(2, COLOR.goldN));
    add(text(scene, cx, cy, `${i + 1}`, 17, on ? '#ffffff' : dim, { fontStyle: on ? 'bold' : 'normal' }).setOrigin(0.5));
  });
}

/** 바로 앞 달·해와 견준 한 줄 */
function compared(l: LookBack): string {
  const then = l.year ? '지난해' : '앞 달';
  if (l.before === null) return l.year ? '처음으로 적은 한 해예요' : '처음으로 적은 달이에요';
  const d = l.games - l.before;
  return d === 0 ? `${then}만큼 뒀어요` : `${then}보다 ${Math.abs(d)}판 ${d > 0 ? '더' : '덜'} 뒀어요`;
}

/** 1장: 몇 판을 뒀나 */
function coverPage(scene: Scene, add: Add, l: LookBack, name: string, missing: number): void {
  const cx = PW / 2;
  add(text(scene, cx, 48, name ? `소환사 ${name}의 연대기` : '나의 연대기', 21, DIM, { fontStyle: 'bold' }).setOrigin(0.5));
  add(text(scene, cx, 96, `${l.label} 돌아보기`, 40, RED, { fontStyle: '900' }).setOrigin(0.5));
  const n = text(scene, cx, 200, `${l.games}`, 120, INK, { fontStyle: '900' }).setOrigin(0.5);
  add(n, text(scene, cx + n.width / 2 + 12, 232, '판', 36, INK, { fontStyle: '900' }).setOrigin(0, 0.5));
  add(text(scene, cx, 286, compared(l), 21, DIM, { fontStyle: 'bold' }).setOrigin(0.5));
  stats(scene, add, [['이긴 판', `${l.wins}`], ['승률', `${l.rate}%`], ['판을 둔 날', `${l.days}일`]], 32, 322, PW - 64, 92, INK, DIM, 0xffffff, 0.38);
  add(text(scene, 32, 446, l.year ? '달마다 둔 판' : '판을 둔 날', 20, RED, { fontStyle: '900' }).setOrigin(0, 0.5));
  if (l.year) yearBars(scene, add, l, 28, 470, PW - 56, 310, INK, DIM, REDN);
  else monthDays(scene, add, l, 44, 472, PW - 88, 312, DIM, REDN);
  if (missing > 0) add(fitText(text(scene, cx, PH - 28, `자세한 기록이 남지 않은 예전 판 ${missing}판은 빠졌어요`, 17, DIM).setOrigin(0.5), PW - 48));
}

function stats(scene: Scene, add: Add, list: readonly (readonly [string, string])[], x: number, y: number, w: number, h: number, ink: string, dim: string, fill: number, alpha: number): void {
  const bw = (w - (list.length - 1) * 10) / list.length;
  list.forEach(([label, v], i) => {
    const bx = x + i * (bw + 10);
    add(scene.add.rectangle(bx, y, bw, h, fill, alpha).setOrigin(0).setStrokeStyle(1, COLOR.brass));
    add(fitText(text(scene, bx + bw / 2, y + h * 0.4, v, 34, ink, { fontStyle: '900' }).setOrigin(0.5), bw - 12));
    add(text(scene, bx + bw / 2, y + h * 0.78, label, 17, dim, { fontStyle: 'bold' }).setOrigin(0.5));
  });
}

const heading = (scene: Scene, add: Add, title: string) => add(text(scene, PW / 2, 56, title, 34, RED, { fontStyle: '900' }).setOrigin(0.5), scene.add.rectangle(PW / 2, 88, 220, 2, COLOR.brass));

/** 2장: 가장 많이 함께한 체스맨 */
function matePage(scene: Scene, add: Add, l: LookBack): void {
  heading(scene, add, '가장 많이 함께한 이');
  const [mate, ...rest] = l.chess;
  if (!mate) return void add(text(scene, PW / 2, PH / 2, '함께한 체스맨이\n적혀 있지 않아요', 22, DIM, { align: 'center', lineSpacing: 8 }).setOrigin(0.5));
  const def = chessman(mate.id);
  const [x, y, w, h] = [32, 116, 290, 400];
  add(...chessmanPortrait(scene, mate.id, x, y, w, h), scene.add.rectangle(x, y, w, h).setOrigin(0).setStrokeStyle(5, ATTR_COLORS[def.attribute]));
  const tx = x + w + 26;
  const tw = PW - tx - 28;
  add(text(scene, tx, 176, def.name, 34, INK, { fontStyle: '900', lineSpacing: 4, wordWrap: { width: tw, useAdvancedWrap: true } }).setOrigin(0, 0));
  add(text(scene, tx, 300, `${mate.games}판`, 58, RED, { fontStyle: '900' }).setOrigin(0, 0.5));
  add(fitText(text(scene, tx, 352, `${l.games}판 가운데 함께한 판`, 19, DIM, { fontStyle: 'bold' }).setOrigin(0, 0.5), tw));
  add(fitText(text(scene, tx, 412, mate.wins ? `함께 ${mate.wins}번 이겼어요` : '아직 함께 이기지는 못했어요', 22, INK, { fontStyle: 'bold' }).setOrigin(0, 0.5), tw));
  if (rest.length) add(text(scene, 32, 552, '그다음으로 함께한 이', 20, RED, { fontStyle: '900' }).setOrigin(0, 0.5));
  rest.slice(0, 3).forEach((c, i) => {
    const cy = 580 + i * 76;
    add(scene.add.rectangle(32, cy, PW - 64, 68, 0xffffff, 0.38).setOrigin(0));
    add(...chessmanFace(scene, c.id, 40, cy + 6, 56, ATTR_COLORS[chessman(c.id).attribute]));
    add(fitText(text(scene, 112, cy + 34, chessman(c.id).name, 21, INK, { fontStyle: 'bold' }).setOrigin(0, 0.5), 330));
    add(text(scene, PW - 48, cy + 34, `${c.games}판 ${c.wins}승`, 21, INK).setOrigin(1, 0.5));
  });
}

/** 3장: 가장 자주 걸은 맵과 온라인에서 만난 사람 */
function roadPage(scene: Scene, add: Add, l: LookBack): void {
  heading(scene, add, '가장 자주 걸은 길');
  const [map, ...rest] = l.maps;
  let y = 116;
  if (map) {
    const key = assetId.map(map.id);
    if (scene.textures.exists(key)) add(coverImage(scene, key, 32, y, PW - 64, 290, 0.4));
    else add(leather(scene, 32, y, PW - 64, 290));
    add(scene.add.rectangle(32, y + 206, PW - 64, 84, 0x140c06, 0.72).setOrigin(0), scene.add.rectangle(32, y, PW - 64, 290).setOrigin(0).setStrokeStyle(4, COLOR.brass));
    add(fitText(text(scene, 52, y + 248, map.name, 32, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), 380), text(scene, PW - 52, y + 248, `${map.games}판 ${map.wins}승`, 24, '#ffffff', { fontStyle: 'bold' }).setOrigin(1, 0.5));
    y += 306;
    rest.slice(0, 3).forEach((m) => {
      add(scene.add.rectangle(32, y, PW - 64, 52, 0xffffff, 0.38).setOrigin(0));
      add(fitText(text(scene, 50, y + 26, m.name, 21, INK, { fontStyle: 'bold' }).setOrigin(0, 0.5), 380), text(scene, PW - 48, y + 26, `${m.games}판 ${m.wins}승`, 20, INK).setOrigin(1, 0.5));
      y += 58;
    });
  }
  y = 640;
  add(text(scene, 32, y, '온라인에서 만난 이', 20, RED, { fontStyle: '900' }).setOrigin(0, 0.5));
  if (!l.met.length) return void add(text(scene, 32, y + 40, l.online ? '같은 편끼리만 겨뤘어요' : '아직 온라인에서 만난 사람이 없어요', 20, DIM).setOrigin(0, 0.5));
  const bw = (PW - 64 - 20) / 3;
  l.met.slice(0, 3).forEach((m, i) => {
    const x = 32 + i * (bw + 10);
    add(scene.add.rectangle(x, y + 24, bw, 96, 0xffffff, 0.38).setOrigin(0).setStrokeStyle(1, COLOR.brass));
    add(fitText(text(scene, x + bw / 2, y + 58, m.name, 25, INK, { fontStyle: '900' }).setOrigin(0.5), bw - 16), text(scene, x + bw / 2, y + 96, `${m.games}판`, 19, DIM, { fontStyle: 'bold' }).setOrigin(0.5));
  });
}

/** 기억에 남은 것들: 이름 · 값 (없는 것은 빠짐) */
function moments(l: LookBack): [string, string][] {
  return [
    ...(l.fast ? [['가장 빨리 이긴 판', `${l.fast.turns}턴 · ${mapKeyName(l.fast.map)}`] as [string, string]] : []),
    ...(l.best > 0 ? [['가장 긴 연승', `${l.best}판`] as [string, string]] : []),
    ['이긴 전투', `${l.fights}번`],
    ...(l.luck !== null ? [['주사위 운 평균', `${l.luck}${l.luck >= 58 ? ' · 좋은 편' : l.luck <= 42 ? ' · 나쁜 편' : ' · 보통'}`] as [string, string]] : []),
    ['지나온 턴', `${l.turns}턴`],
    ['모은 등유', `${l.oil}`],
  ];
}

/** 4장: 기억에 남은 것과 별명 */
function momentPage(scene: Scene, add: Add, l: LookBack): void {
  heading(scene, add, '기억에 남은 것');
  moments(l).forEach(([label, v], i) => {
    const y = 116 + i * 72;
    add(scene.add.rectangle(32, y, PW - 64, 64, 0xffffff, 0.38).setOrigin(0));
    add(text(scene, 52, y + 32, label, 21, DIM, { fontStyle: 'bold' }).setOrigin(0, 0.5), fitText(text(scene, PW - 52, y + 32, v, 26, INK, { fontStyle: '900' }).setOrigin(1, 0.5), PW - 320));
  });
  const n = lookBackName(l);
  add(text(scene, PW / 2, 578, l.year ? '이 해의 나는' : '이 달의 나는', 22, DIM, { fontStyle: 'bold' }).setOrigin(0.5));
  const band = ribbon(scene, 600, 110, REDN);
  add(band.setPosition(PW / 2, 688), fitText(text(scene, PW / 2, 682, n.name, 36, '#ffffff', { fontStyle: '900', stroke: '#3a120c', strokeThickness: 5 }).setOrigin(0.5), 440));
  add(fitText(text(scene, PW / 2, 790, n.why, 21, INK, { fontStyle: 'bold' }).setOrigin(0.5), PW - 64));
}

/** 보낼 그림 한 장을 (0, 0)부터 그림 */
function drawCard(scene: Scene, l: LookBack, name: string): GameObjects.Container {
  const c = scene.add.container(0, 0);
  const add: Add = (...o) => void c.add(o);
  const bg = l.maps[0] ? assetId.map(l.maps[0].id) : '';
  if (bg && scene.textures.exists(bg)) add(coverImage(scene, bg, 0, 0, CW, CH, 0.4));
  else add(leather(scene, 0, 0, CW, CH));
  add(scene.add.rectangle(0, 0, CW, CH, 0x140c06, 0.7).setOrigin(0));
  add(text(scene, 44, 56, '굴려라 기사단', 24, COLOR.ink, { fontStyle: '900' }).setOrigin(0, 0.5), fitText(text(scene, 44, 104, `${l.label} 돌아보기`, 44, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), CW - 88));
  const mate = l.chess[0];
  const [px, py, pw, ph] = [44, 148, 240, 320];
  if (mate) {
    const def = chessman(mate.id);
    add(...chessmanPortrait(scene, mate.id, px, py, pw, ph));
    add(scene.add.rectangle(px, py + ph - 60, pw, 60, 0x000000, 0.7).setOrigin(0), text(scene, px + pw / 2, py + ph - 43, `${mate.games}판을 함께한`, 16, COLOR.ink).setOrigin(0.5));
    add(fitText(text(scene, px + pw / 2, py + ph - 19, def.name, 20, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), pw - 16), scene.add.rectangle(px, py, pw, ph).setOrigin(0).setStrokeStyle(4, ATTR_COLORS[def.attribute]));
  }
  const x = mate ? px + pw + 26 : px;
  const w = CW - 44 - x;
  const n = lookBackName(l);
  add(fitText(text(scene, x, 170, name ? `소환사 ${name}` : '나', 26, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), w));
  add(fitText(text(scene, x, 220, n.name, 38, COLOR.gold, { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }).setOrigin(0, 0.5), w));
  add(fitText(text(scene, x, 264, n.why, 20, COLOR.ink).setOrigin(0, 0.5), w), scene.add.rectangle(x, 290, w, 2, COLOR.goldN, 0.7).setOrigin(0));
  const n0 = text(scene, x, 344, `${l.games}`, 78, '#ffffff', { fontStyle: '900' }).setOrigin(0, 0.5);
  add(n0, text(scene, x + n0.width + 8, 362, '판', 28, '#ffffff', { fontStyle: '900' }).setOrigin(0, 0.5));
  stats(scene, add, [['이긴 판', `${l.wins}`], ['승률', `${l.rate}%`], ['둔 날', `${l.days}일`]], x, 394, w, 74, '#ffffff', COLOR.muted, 0x000000, 0.5);
  const rows: [string, string][] = [...(l.maps[0] ? [['가장 자주 걸은 길', `${l.maps[0].name} · ${l.maps[0].games}판`] as [string, string]] : []), ...moments(l)].slice(0, 4);
  rows.forEach(([label, v], i) => {
    const y = 488 + i * 42;
    add(scene.add.rectangle(44, y, CW - 88, 37, 0x000000, 0.45).setOrigin(0));
    add(text(scene, 58, y + 18, label, 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5), fitText(text(scene, CW - 58, y + 18, v, 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0.5), 400));
  });
  if (l.year) yearBars(scene, add, l, 44, 664, CW - 88, 180, '#ffffff', COLOR.muted, COLOR.goldN);
  else monthDays(scene, add, l, 44, 660, CW - 88, 188, COLOR.muted, 0xb5542a);
  add(text(scene, CW / 2, CH - 32, `함께 굴려요 · ${SITE}`, 17, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5));
  add(scene.add.rectangle(CW / 2, CH / 2, CW - 8, CH - 8).setStrokeStyle(5, COLOR.goldN), ...studs(scene, 0, 0, CW, CH, 16, 5));
  return c;
}

/** 돌아보기 창. period를 주지 않으면 이달 (이달에 둔 판이 없으면 가장 가까운 달) */
export function lookBackPanel(scene: Scene, o: { period?: string; toast: (msg: string) => void; onClose: () => void; depth?: number }): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const save = loadSave();
  const months = monthsOf(save);
  const all = periodsOf(months);
  const logged = Object.values(months).reduce((n, m) => n + m.games, 0);
  let period = o.period && lookBack(months, o.period) ? o.period : lookBack(months, monthKey(new Date())) ? monthKey(new Date()) : (all.months.at(-1) ?? '');
  let page = 0;
  const h = 72 + 62 + PH + 88;
  const top = Math.round((H - h) / 2);
  const x0 = (W - PW) / 2;

  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.75).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, H / 2, W - 20, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(o.depth ?? 985);
  const close = () => {
    c.destroy();
    o.onClose();
  };
  shade.on('pointerdown', close);
  c.add([text(scene, 32, top + 38, '돌아보기', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), button(scene, W - 130, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle })]);

  let body: GameObjects.Container | null = null;
  const go = (to: { period?: string; page: number }) => {
    period = to.period ?? period;
    page = to.page;
    draw();
  };
  const draw = () => {
    body?.destroy();
    const b = (body = scene.add.container(0, 0));
    c.add(b);
    const l = lookBack(months, period);
    if (!l) return void b.add(text(scene, W / 2, H / 2, '아직 돌아볼 판이 없어요.\n한 판을 끝내면 여기에 적혀요.', 22, COLOR.ink, { align: 'center', lineSpacing: 8 }).setOrigin(0.5));
    // 어느 달·해를 볼지
    const list = l.year ? all.years : all.months;
    const at = list.indexOf(period);
    const y = top + 72;
    const small = { w: 60, h: 48, size: 22, align: 'center' as const, color: COLOR.subtle };
    b.add([
      button(scene, x0, y, '◀', () => go({ period: list[at - 1], page }), { ...small, disabled: at <= 0 }),
      text(scene, x0 + 60 + 125, y + 24, l.label, 24, COLOR.ink, { fontStyle: '900' }).setOrigin(0.5),
      button(scene, x0 + 310, y, '▶', () => go({ period: list[at + 1], page }), { ...small, disabled: at >= list.length - 1 }),
      button(scene, x0 + PW - 200, y, l.year ? '달로 보기' : '한 해로 보기', () => go({ period: l.year ? all.months.filter((m) => m.startsWith(period)).at(-1)! : period.slice(0, 4), page }), { w: 200, h: 48, size: 19, align: 'center', color: 0x1f5a6a }),
    ]);

    const p = scene.add.container(x0, y + 62);
    b.add(p);
    const add: Add = (...objs) => void p.add(objs);
    if (page < PAGES - 1) {
      const paper = scene.add.rectangle(0, 0, PW, PH, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
      add(parchment(scene, 0, 0, PW, PH), scene.add.rectangle(PW / 2, PH / 2, PW - 4, PH - 4).setStrokeStyle(4, COLOR.brass), paper);
      // 종이를 누르면 다음 장
      onPress(paper, () => go({ page: page + 1 }));
      if (page === 0) coverPage(scene, add, l, save.name, save.games - logged);
      else if (page === 1) matePage(scene, add, l);
      else if (page === 2) roadPage(scene, add, l);
      else momentPage(scene, add, l);
    } else {
      const rt = scene.add.renderTexture(0, 0, CW * SCALE, CH * SCALE).setOrigin(0);
      const card = drawCard(scene, l, save.name).setScale(SCALE);
      rt.draw(card);
      card.destroy();
      const view = (PH - 116) / CH;
      add(rt.setPosition((PW - CW * view) / 2, 0).setScale(view / SCALE));
      const note = text(scene, PW / 2, PH - 12, '', 17, COLOR.muted).setOrigin(0.5);
      add(note);
      sendImageButton(scene, p, rt, {
        x: 0,
        y: PH - 100,
        w: PW,
        what: '그림',
        file: `굴려라-기사단-${l.label.replace(/ /g, '-')}.jpg`,
        body: `굴려라 기사단 · ${save.name ? `소환사 ${save.name}의 ` : ''}${l.label} 돌아보기\nhttps://${SITE}/`,
        toast: o.toast,
        say: (msg) => note.active && fitText(note.setText(msg), PW - 20),
        ready: `${l.games}판을 걸어온 이야기를 친구에게 보내 보세요`,
      });
    }

    // 장 넘기기
    const by = y + 62 + PH + 14;
    b.add([button(scene, x0, by, '◀ 앞 장', () => go({ page: page - 1 }), { w: 190, h: 60, size: 21, align: 'center', color: COLOR.subtle, disabled: page === 0 }), button(scene, x0 + PW - 190, by, '다음 장 ▶', () => go({ page: page + 1 }), { w: 190, h: 60, size: 21, align: 'center', disabled: page === PAGES - 1 })]);
    for (let i = 0; i < PAGES; i++) b.add(scene.add.circle(W / 2 + (i - (PAGES - 1) / 2) * 30, by + 30, i === page ? 9 : 6, i === page ? COLOR.goldN : COLOR.brass, i === page ? 1 : 0.5));
  };
  draw();
  return c;
}

/** 한 해가 끝날 무렵(12월 25일~1월 10일) 처음 화면에서 한 번 권할 해. 이미 봤거나 판이 적으면 null */
const SEEN_KEY = 'dbr-year-seen';
export function yearToOffer(now = new Date()): { year: string; games: number } | null {
  const [m, d] = [now.getMonth(), now.getDate()];
  const year = m === 11 && d >= 25 ? now.getFullYear() : m === 0 && d <= 10 ? now.getFullYear() - 1 : null;
  if (year === null) return null;
  try {
    if (localStorage.getItem(SEEN_KEY) === String(year)) return null;
  } catch {
    return null;
  }
  const l = lookBack(monthsOf(loadSave()), String(year));
  return l && l.games >= 5 ? { year: l.period, games: l.games } : null;
}

export function yearSeen(year: string): void {
  try {
    localStorage.setItem(SEEN_KEY, year);
  } catch {
    /* 저장 못 하면 다음에도 권함 */
  }
}
