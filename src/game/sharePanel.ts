import { GameObjects, Scene } from 'phaser';
import { chessman } from '../rules';
import { assetId } from './assets';
import { shareImage } from './device';
import { chessmanFace, chessmanPortrait, coverImage } from './portrait';
import type { ResultCard } from './resultView';
import { seatBadge } from './seatMark';
import { ATTR_COLORS, COLOR, button, fitText, text } from './theme';

/** 그림 크기 (그리는 자리). 보내는 파일은 1.5배인 1080×1350 — 메신저·사회관계망에서 잘리지 않는 4:5 */
const CW = 720;
const CH = 900;
const SCALE = 1.5;
const SITE = 'h0623-dev.github.io/dice-board-rpg';

/** 결과 그림을 (0, 0)부터 720×900으로 그림 */
function drawCard(scene: Scene, card: ResultCard, mapId: string): GameObjects.Container {
  const c = scene.add.container(0, 0);
  const add = (...o: GameObjects.GameObject[]) => c.add(o);
  add(scene.add.rectangle(0, 0, CW, CH, 0x24170e).setOrigin(0));
  const bg = assetId.map(mapId);
  if (scene.textures.exists(bg)) add(coverImage(scene, bg, 0, 0, CW, CH, 0.4));
  add(scene.add.rectangle(0, 0, CW, CH, 0x140c06, 0.62).setOrigin(0));
  add(scene.add.rectangle(CW / 2, CH / 2, CW - 24, CH - 24).setStrokeStyle(5, COLOR.goldN));
  add(scene.add.rectangle(CW / 2, CH / 2, CW - 42, CH - 42).setStrokeStyle(1, COLOR.goldN, 0.6));

  add(text(scene, 48, 62, '굴려라 기사단', 36, COLOR.gold, { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }).setOrigin(0, 0.5));
  add(text(scene, 48, 98, '등불 전쟁 연대기', 18, COLOR.ink, { stroke: '#000000', strokeThickness: 3 }).setOrigin(0, 0.5));
  add(text(scene, CW - 48, 66, card.date, 19, COLOR.ink, { stroke: '#000000', strokeThickness: 3 }).setOrigin(1, 0.5));

  // 왼쪽: 대표 체스맨 카드 그림, 오른쪽: 순위·이름·맵·한 줄
  const [px, py, pw, ph] = [48, 128, 276, 368];
  if (card.hero) {
    add(...chessmanPortrait(scene, card.hero, px, py, pw, ph));
    add(scene.add.rectangle(px, py + ph - 48, pw, 48, 0x000000, 0.62).setOrigin(0));
    add(fitText(text(scene, px + pw / 2, py + ph - 24, chessman(card.hero).name, 20, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5), pw - 20));
    add(scene.add.rectangle(px, py, pw, ph).setOrigin(0).setStrokeStyle(4, card.won ? COLOR.goldN : ATTR_COLORS[chessman(card.hero).attribute]));
  }
  const x = px + pw + 30;
  const w = CW - 48 - x;
  const tone = card.won ? COLOR.gold : COLOR.ink;
  add(fitText(text(scene, x, py + 60, card.big, 104, tone, { fontStyle: '900', stroke: '#000000', strokeThickness: 10 }).setOrigin(0, 0.5), w));
  add(fitText(text(scene, x, py + 148, card.name, 32, COLOR.ink, { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }).setOrigin(0, 0.5), w));
  add(scene.add.rectangle(x, py + 178, w, 2, COLOR.goldN, 0.8).setOrigin(0));
  add(fitText(text(scene, x, py + 206, card.place, 20, COLOR.gold, { fontStyle: 'bold', stroke: '#000000', strokeThickness: 3 }).setOrigin(0, 0.5), w));
  add(text(scene, x, py + 238, `「${card.line}」`, 24, COLOR.ink, { fontStyle: 'bold', stroke: '#000000', strokeThickness: 4, lineSpacing: 6, wordWrap: { width: w, useAdvancedWrap: true } }));

  // 순위표: 순위 · 색 · 이름 · 체스맨 얼굴 · 전투 승 · 도착
  const top = 520;
  const gap = Math.min(66, 316 / card.rows.length);
  const rh = gap - 6;
  const face = Math.min(46, rh - 6);
  card.rows.forEach((r, i) => {
    const y = top + i * gap;
    add(scene.add.rectangle(48, y, CW - 96, rh, r.won ? 0x5a4210 : 0x000000, r.won ? 0.75 : 0.5).setOrigin(0).setStrokeStyle(r.mine ? 3 : 1, r.mine ? COLOR.goldN : COLOR.line));
    const cy = y + rh / 2;
    add(text(scene, 62, cy, `${r.rank}위`, 24, r.won ? COLOR.gold : COLOR.ink, { fontStyle: '900' }).setOrigin(0, 0.5));
    add(seatBadge(scene, 112, cy, 22, r.player));
    add(fitText(text(scene, 142, cy, r.name, 21, COLOR.ink, { fontStyle: r.mine ? '900' : 'normal' }).setOrigin(0, 0.5), 148));
    r.chessmen.slice(0, 4).forEach((id, k) => add(...chessmanFace(scene, id, 298 + k * (face + 5), cy - face / 2, face, COLOR.line)));
    add(fitText(text(scene, 576, cy, `전투 ${r.battleWins}승`, 18, COLOR.ink).setOrigin(1, 0.5), 74));
    add(fitText(text(scene, CW - 60, cy, r.goal, 18, r.goal === '도착' ? COLOR.gold : COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0.5), 74));
  });
  add(text(scene, CW / 2, CH - 42, `함께 굴려요 · ${SITE}`, 19, COLOR.gold, { fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5));
  return c;
}

/** 그려 둔 그림판을 사진 파일(JPEG)로 */
function toBlob(rt: GameObjects.RenderTexture): Promise<Blob> {
  return new Promise((done, fail) => {
    rt.snapshot((img) => {
      const data = img instanceof HTMLImageElement ? img.src : '';
      const [, body] = data.split('base64,');
      if (!body) return fail(new Error('그림을 만들지 못했어요'));
      const raw = atob(body);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      done(new Blob([bytes], { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  });
}

interface SendOptions {
  x: number;
  y: number;
  w: number;
  what: '그림' | '사진' | '영상';
  file: string;
  body: string;
  toast: (msg: string) => void;
  say: (msg: string) => void;
  ready: string;
  onSent?: () => void;
}

/**
 * 「그림 보내기 ↗」(공유 창이 있을 때) 또는 「그림 저장」 단추. 파일이 다 만들어지면 눌리게 바뀜.
 * 보내기는 손을 뗄 때 (휴대폰 브라우저는 손을 뗄 때만 공유 창을 허용). what = 그림 · 사진
 */
export function sendImageButton(
  scene: Scene,
  c: GameObjects.Container,
  rt: GameObjects.RenderTexture,
  o: SendOptions,
): void {
  sendFileButton(scene, c, toBlob(rt), o);
}

/** 다 만들어지면 눌리는 보내기 단추. 그림 · 사진 · 영상이 같이 씀 */
export function sendFileButton(scene: Scene, c: GameObjects.Container, made: Promise<Blob>, o: SendOptions): void {
  const { what } = o;
  const opt = { w: o.w, h: 72, size: 21, align: 'center' as const };
  let btn = button(scene, o.x, o.y, `${what} 만드는 중…`, () => undefined, { ...opt, disabled: true });
  c.add(btn);
  made
    .then((blob) => {
      if (!c.active) return;
      const image = shareImage(blob, o.file, '굴려라 기사단', o.body);
      btn.destroy();
      if (!image) {
        btn = button(scene, o.x, o.y, `${what} 보내기`, () => undefined, { ...opt, disabled: true });
        o.say('이 앱에서는 파일을 보낼 수 없어요. 화면을 찍어서 보내 주세요.');
      } else {
        btn = button(scene, o.x, o.y, image.how === 'share' ? `${what} 보내기 ↗` : `${what} 저장`, () => {
          void image.run().then((how) => {
            if (how !== 'failed') o.onSent?.();
            if (how === 'saved') o.toast(`${what}을 저장했어요 (내려받은 파일)`);
            else if (how === 'failed') o.toast(`${what}을 보내지 못했어요`);
          });
        }, { ...opt, onRelease: true });
        o.say(o.ready);
      }
      c.add(btn);
    })
    .catch(() => c.active && o.say(`${what}을 만들지 못했어요. 창을 닫고 다시 해 주세요.`));
}

export interface SharePanelOptions {
  card: ResultCard;
  mapId: string;
  /** 그림과 함께 보낼 글 */
  body: string;
  /** 다시보기 주소 보내기 (서버가 없거나 기록이 없으면 null) */
  link: (() => Promise<void>) | null;
  /** 도전장 보내기 (이 기기 사람이 둔 판이고 서버가 있을 때만) */
  duel?: (() => Promise<void>) | null;
  toast: (msg: string) => void;
  depth?: number;
}

/**
 * 결과 자랑하기 창 [제안 2026-12-28]: 결과 그림을 미리 보여 주고 「그림 보내기」 / 「다시보기 주소 보내기」.
 * 보내기는 손을 뗄 때 (휴대폰 브라우저는 손을 뗄 때만 공유 창을 허용).
 */
export function sharePanel(scene: Scene, o: SharePanelOptions): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive();
  const extra = o.duel ? 84 : 0;
  const view = Math.min(1, (H - 330 - extra) / CH, (W - 90) / CW);
  const [vw, vh] = [CW * view, CH * view];
  const h = vh + 250 + extra;
  const top = (H - h) / 2;
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, H / 2, W - 24, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(o.depth ?? 700);
  const close = () => c.destroy();
  shade.on('pointerdown', close);
  c.add(text(scene, 36, top + 38, '결과 자랑하기', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 132, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));

  // 보내는 그림 그대로를 줄여서 미리 보여 줌
  const rt = scene.add.renderTexture(0, 0, CW * SCALE, CH * SCALE).setOrigin(0);
  const drawing = drawCard(scene, o.card, o.mapId).setScale(SCALE);
  rt.draw(drawing);
  drawing.destroy();
  c.add(rt.setPosition((W - vw) / 2, top + 72).setScale(view / SCALE));

  const by = top + 72 + vh + 22;
  const bw = o.link ? (W - 72 - 12) / 2 : W - 72;
  const note = fitText(text(scene, W / 2, by + 104 + extra, '', 17, COLOR.muted).setOrigin(0.5), W - 72);
  c.add(note);
  if (o.link) {
    const send = o.link;
    c.add(button(scene, 36 + bw + 12, by, '다시보기 주소 보내기', () => void send(), { w: bw, h: 72, size: 20, align: 'center', color: 0x1f5a6a, onRelease: true }));
  }
  if (o.duel) {
    const duel = o.duel;
    c.add(button(scene, 36, by + 84, '도전장 보내기 ↗ · 똑같은 판에서 겨루기', () => void duel(), { w: W - 72, h: 72, size: 21, align: 'center', color: 0x8a3a2a, onRelease: true }));
  }
  sendImageButton(scene, c, rt, {
    x: 36,
    y: by,
    w: bw,
    what: '그림',
    file: '굴려라-기사단-결과.jpg',
    body: o.body,
    toast: o.toast,
    say: (msg) => note.active && fitText(note.setScale(1).setText(msg), W - 72),
    ready: o.link ? (o.duel ? '다시보기 주소와 도전장은 7일 동안 열 수 있어요' : '다시보기 주소는 7일 동안 볼 수 있어요') : '',
  });
  return c;
}
