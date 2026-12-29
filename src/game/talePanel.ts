import type { GameObjects, Scene } from 'phaser';
import { chessman, type Action, type GameConfig } from '../rules';
import { assetId } from './assets';
import { shareText } from './device';
import { chessmanFace, coverImage } from './portrait';
import { seatBadge } from './seatMark';
import { sendImageButton } from './sharePanel';
import { gameTale, taleText, trimTale, type Tale, type TaleBeat } from './tale';
import { COLOR, button, fitText, onPress, personalName, playerColor, text, usePlayerColors } from './theme';

/** 이야기 한 쪽 크기 (그리는 자리). 보내는 파일은 1.5배 */
const PW = 720;
const PH = 1040;
const SCALE = 1.5;
const HOME = 'https://h0623-dev.github.io/dice-board-rpg/';
const INK = '#2f1c0c';

export interface TalePanelOptions {
  config: GameConfig;
  actions: readonly Action[];
  /** 「2026년 12월 29일」 */
  date: string;
  depth: number;
  /** 고른 대목부터 다시보기. 없으면 대목을 고를 수 없음 */
  onWatch: ((at: number) => void) | null;
  toast: (msg: string) => void;
}

interface Row {
  beat: TaleBeat;
  y: number;
  h: number;
}

/** 이야기 한 쪽을 (0, 0)부터 그림. 자리가 모자라면 덜 중요한 대목부터 뺌 */
function drawPage(scene: Scene, tale: Tale, mapId: string, date: string): { page: GameObjects.Container; rows: Row[] } {
  const c = scene.add.container(0, 0);
  const add = (...o: GameObjects.GameObject[]) => c.add(o);
  add(scene.add.rectangle(0, 0, PW, PH, 0xf3e2bd).setOrigin(0));
  // 맨 위: 그 맵 그림을 띠로
  const band = 176;
  const bg = assetId.map(mapId);
  if (scene.textures.exists(bg)) add(coverImage(scene, bg, 0, 0, PW, band, 0.4));
  add(scene.add.rectangle(0, 0, PW, band, 0x140c06, 0.58).setOrigin(0));
  add(scene.add.rectangle(0, band, PW, 4, COLOR.goldN).setOrigin(0));
  const ink = { stroke: '#000000', strokeThickness: 3 };
  add(text(scene, 34, 34, '등불 전쟁 연대기', 18, COLOR.ink, ink).setOrigin(0, 0.5));
  add(text(scene, PW - 34, 34, date, 18, COLOR.ink, ink).setOrigin(1, 0.5));
  add(fitText(text(scene, PW / 2, 84, `「${tale.title}」`, 40, COLOR.gold, { fontStyle: '900', stroke: '#000000', strokeThickness: 6 }).setOrigin(0.5), PW - 80));
  add(fitText(text(scene, PW / 2, 124, tale.place, 19, COLOR.ink, ink).setOrigin(0.5), PW - 80));
  // 나온 사람: 띠 아래 끝에 걸치게
  const face = 60;
  const step = Math.min(112, (PW - 60) / tale.cast.length);
  tale.cast.forEach((p, i) => {
    const x = PW / 2 + (i - (tale.cast.length - 1) / 2) * step;
    add(...chessmanFace(scene, p.chessman, x - face / 2, 150, face, playerColor(p.player)));
    const label = fitText(text(scene, 0, 227, p.name, 17, INK, { fontStyle: 'bold' }).setOrigin(0, 0.5), step - 28);
    const w = 22 + label.width;
    add(seatBadge(scene, x - w / 2, 227, 18, p.player), label.setX(x - w / 2 + 22));
  });

  const [left, faceW, top, bottom] = [36, 54, 256, PH - 104];
  const tx = left + faceW + 16;
  // 「16 대 10」이 줄 끝에서 갈라지지 않게
  const rowOf = (b: TaleBeat) => text(scene, tx, 0, b.text.replace(/(\d) 대 (\d)/g, '$1\u00a0대\u00a0$2'), 22, INK, { lineSpacing: 6, wordWrap: { width: PW - tx - left, useAdvancedWrap: true } });
  let beats = tale.beats;
  let texts = beats.map(rowOf);
  const need = () => texts.reduce((n, t) => n + Math.max(faceW, t.height), 0) + (texts.length - 1) * 14;
  while (need() > bottom - top) {
    const less = trimTale(beats);
    if (!less) break;
    texts.forEach((t) => t.destroy());
    beats = less;
    texts = beats.map(rowOf);
  }
  const gap = Math.min(26, 14 + (bottom - top - need()) / Math.max(1, beats.length));
  let y = top;
  const rows = beats.map((beat, i): Row => {
    const t = texts[i];
    const h = Math.max(faceW, t.height);
    if (beat.cast.length) {
      add(...chessmanFace(scene, beat.cast[0], left, y + (h - faceW) / 2, faceW, 0x7a5a34));
      if (beat.cast[1]) add(...chessmanFace(scene, beat.cast[1], left + faceW - 20, y + (h + faceW) / 2 - 24, 28, 0x7a5a34));
    } else {
      // 사람이 없는 대목은 등불빛 마름모
      const g = scene.add.graphics();
      const [cx, cy] = [left + faceW / 2, y + h / 2];
      g.fillStyle(0xb8781c, 1).fillPoints([{ x: cx, y: cy - 13 }, { x: cx + 9, y: cy }, { x: cx, y: cy + 13 }, { x: cx - 9, y: cy }] as never, true);
      add(g);
    }
    add(t.setY(y + (h - t.height) / 2));
    const row = { beat, y, h };
    y += h + gap;
    return row;
  });
  add(scene.add.rectangle(PW / 2, PH - 88, PW - 120, 2, 0xb8781c, 0.7));
  add(fitText(text(scene, PW / 2, PH - 58, tale.end, 23, '#7a3d0c', { fontStyle: '900' }).setOrigin(0.5), PW - 72));
  add(text(scene, PW / 2, PH - 26, `굴려라 기사단 · ${HOME.replace(/^https:\/\/|\/$/g, '')}`, 16, '#7a5a34').setOrigin(0.5));
  add(scene.add.rectangle(PW / 2, PH / 2, PW - 10, PH - 10).setStrokeStyle(4, 0x7a4a1c));
  return { page: c, rows };
}

/** 판 이야기 창 [제안 2026-12-29]. 끝나지 않은 판이면 null */
export function talePanel(scene: Scene, o: TalePanelOptions): GameObjects.Container | null {
  const tale = gameTale(o.config, o.actions, (id) => personalName(chessman(id).name));
  if (!tale) return null;
  usePlayerColors(tale.cast.map((p) => p.alliance));
  const { width: W, height: H } = scene.scale;
  const foot = 126 + (o.onWatch ? 70 : 0);
  const view = Math.min(1, (H - 24 - 72 - foot) / PH, (W - 60) / PW);
  const [vw, vh] = [PW * view, PH * view];
  const h = 72 + vh + foot;
  const top = (H - h) / 2;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, H / 2, W - 24, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(o.depth);
  const close = () => c.destroy();
  shade.on('pointerdown', close);
  c.add(text(scene, 36, top + 38, '판 이야기', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 132, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));

  // 보내는 그림 그대로를 줄여서 보여 줌
  const rt = scene.add.renderTexture(0, 0, PW * SCALE, PH * SCALE).setOrigin(0);
  const { page, rows } = drawPage(scene, tale, o.config.map.id, o.date);
  rt.draw(page.setScale(SCALE));
  page.destroy();
  const [vx, vy] = [(W - vw) / 2, top + 72];
  c.add(rt.setPosition(vx, vy).setScale(view / SCALE));

  let y = vy + vh + 14;
  if (o.onWatch) {
    const watch = o.onWatch;
    const mark = scene.add.rectangle(0, 0, 10, 10, 0xd8a531, 0.22).setOrigin(0).setStrokeStyle(3, 0xb8781c).setVisible(false);
    c.add(mark);
    const slot = y;
    const hint = text(scene, W / 2, slot + 28, '글을 누르면 그 장면부터 다시 볼 수 있어요', 18, COLOR.muted).setOrigin(0.5);
    c.add(hint);
    let go: GameObjects.Container | null = null;
    for (const r of rows) {
      const at = r.beat.at;
      if (at === null) continue;
      const box = [vx + 18 * view, vy + (r.y - 7) * view, vw - 36 * view, (r.h + 14) * view] as const;
      c.add(
        onPress(scene.add.rectangle(box[0], box[1], box[2], box[3], 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }), () => {
          mark.setPosition(box[0], box[1]).setSize(box[2], box[3]).setVisible(true);
          hint.setVisible(false);
          go?.destroy();
          go = button(scene, W / 2 - 190, slot, '이 장면부터 다시보기 ▶', () => watch(at), { w: 380, h: 56, size: 20, align: 'center', color: 0x1f5a6a });
          c.add(go);
        }),
      );
    }
    y += 70;
  }
  const bw = (W - 72 - 12) / 2;
  const note = text(scene, W / 2, y + 90, '', 17, COLOR.muted).setOrigin(0.5);
  c.add(note);
  const body = taleText(tale, rows.map((r) => r.beat));
  c.add(
    button(scene, 36 + bw + 12, y, '글로 보내기 ↗', () => {
      void shareText('굴려라 기사단', body, HOME).then((how) => {
        if (how === 'copied') o.toast('이야기를 복사했어요. 붙여 넣어 보내세요.');
        else if (how === 'failed') o.toast('이야기를 보내지 못했어요');
      });
    }, { w: bw, h: 72, size: 20, align: 'center', color: 0x1f5a6a, onRelease: true }),
  );
  sendImageButton(scene, c, rt, {
    x: 36,
    y,
    w: bw,
    what: '그림',
    file: '굴려라-기사단-이야기.jpg',
    body: `굴려라 기사단 · 「${tale.title}」\n${HOME}`,
    toast: o.toast,
    say: (msg) => note.active && fitText(note.setText(msg), W - 72),
    ready: '',
  });
  return c;
}
