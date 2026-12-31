import { GameObjects, Scene } from 'phaser';
import type { BoardView } from './field/BoardView';
import { PHOTO_SCALE, photoBand, photoCols, type PhotoInfo } from './photo';
import { seatBadge } from './seatMark';
import { sendImageButton } from './sharePanel';
import { COLOR, button, fitText, text } from './theme';

/** 사진 아래 띠: 게임 이름 · 맵과 턴 · 날짜, 그 밑에 플레이어마다 남은 칸 */
function drawBand(scene: Scene, w: number, h: number, info: PhotoInfo): GameObjects.Container {
  const c = scene.add.container(0, 0);
  const band = photoBand(info.players.length);
  const y = h - band;
  const place = fitText(text(scene, w - 24, y + 30, `${info.where} · ${info.date}`, 19, COLOR.ink).setOrigin(1, 0.5), w - 270);
  c.add([
    scene.add.rectangle(0, y, w, band, 0x24170e).setOrigin(0),
    scene.add.rectangle(0, y, w, 3, COLOR.goldN).setOrigin(0),
    text(scene, 24, y + 30, '굴려라 기사단', 27, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5),
    place,
  ]);
  const cols = photoCols(info.players.length);
  const cw = (w - 48) / cols;
  info.players.forEach((p, i) => {
    const x = 24 + (i % cols) * cw;
    const cy = y + 74 + Math.floor(i / cols) * 38;
    const left = text(scene, 0, cy, p.left, 18, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    const name = fitText(text(scene, x + 28, cy, p.name, 18, COLOR.ink, { fontStyle: p.mine ? '900' : 'normal' }).setOrigin(0, 0.5), cw - 48 - left.width, 11);
    left.setX(name.x + name.displayWidth + 7);
    c.add([seatBadge(scene, x, cy, 20, p.player), name, left]);
  });
  c.add(scene.add.rectangle(w / 2, h / 2, w - 5, h - 5).setStrokeStyle(6, COLOR.goldN));
  return c;
}

/** 찍은 사진을 미리 보여 주고 보내기·저장하는 창. 판은 지금 화면에 보이는 만큼, 단추와 글 없이 담김 */
export function photoPanel(scene: Scene, board: BoardView, info: PhotoInfo, o: { body: string; toast: (msg: string) => void; depth: number; hide: readonly (GameObjects.Text | GameObjects.Container)[]; stage: GameObjects.Container | null }): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const [pw, ph] = [board.photoArea.w, board.photoArea.h + photoBand(info.players.length)];
  const rt = scene.add.renderTexture(0, 0, pw * PHOTO_SCALE, ph * PHOTO_SCALE).setOrigin(0);
  board.drawPhoto(rt, PHOTO_SCALE, o.hide, o.stage);
  const band = drawBand(scene, pw, ph, info).setScale(PHOTO_SCALE);
  rt.draw(band);
  band.destroy();

  const view = Math.min((H - 260) / ph, (W - 72) / pw);
  const [vw, vh] = [pw * view, ph * view];
  const h = vh + 212;
  const top = (H - h) / 2;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, H / 2, W - 24, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(o.depth);
  const close = () => c.destroy();
  shade.on('pointerdown', close);
  c.add(text(scene, 36, top + 38, '판 사진', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  c.add(rt.setPosition((W - vw) / 2, top + 72).setScale(view / PHOTO_SCALE));
  const by = top + 72 + vh + 18;
  const note = text(scene, W / 2, by + 94, '', 17, COLOR.muted).setOrigin(0.5);
  c.add(note);
  sendImageButton(scene, c, rt, {
    x: 36,
    y: by,
    w: W - 72,
    what: '사진',
    file: '굴려라-기사단-판.jpg',
    body: o.body,
    toast: o.toast,
    say: (msg) => note.active && fitText(note.setScale(1).setText(msg), W - 72),
    ready: '판을 끌거나 두 손가락으로 벌린 뒤 찍으면 그대로 담겨요',
  });
  return c;
}
