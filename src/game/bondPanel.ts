import type { GameObjects, Scene } from 'phaser';
import { BONDS, INTROS, bondsOf, chessman, josa, readBond, type Bond } from '../rules';
import { chessmanFace, chessmanPortrait } from './portrait';
import { loadSave, storeSave } from './save';
import { ATTR_COLORS, COLOR, button, fitText, onPress, personalName, text } from './theme';

const LEFT = 32;
const COLS = 2;
const name = (id: string) => personalName(chessman(id).name);

/** 「인연 이야기 · 3/20 · 새 이야기 1」 */
export function bondLine(): string {
  const log = loadSave().bonds ?? {};
  const fresh = Object.values(log).filter((v) => v === 0).length;
  return `인연 이야기 · ${Object.keys(log).length}/${BONDS.length}${fresh ? ` · 새 이야기 ${fresh}` : ''}`;
}

/**
 * 인연 이야기 창 [제안 2026-12-29]: 짝 목록 → 누르면 두 사람의 그림과 주고받은 말. 잠긴 짝은 누르면 여는 법.
 * who를 주면 그 체스맨이 나오는 이야기만 (도감에서 열 때)
 */
export function bondPanel(scene: Scene, onClose: () => void, who?: string): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade]).setDepth(985);
  const list = who ? bondsOf(who) : [...BONDS];
  let page = scene.add.container(0, 0);
  c.add(page);
  const close = () => {
    c.destroy();
    onClose();
  };
  shade.on('pointerdown', close);

  /** 창 바탕을 새로 깔고, 그 위에 놓는 함수와 창 위쪽 높이를 돌려줌 */
  const sheet = (h: number, title: string) => {
    page.destroy();
    page = scene.add.container(0, 0);
    c.add(page);
    const top = Math.max(12, (H - h) / 2);
    const put = <T extends GameObjects.GameObject>(o: T): T => (page.add(o), o);
    put(scene.add.rectangle(W / 2, top + h / 2, W - 24, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive());
    put(fitText(text(scene, LEFT, top + 40, title, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), inner - 116));
    put(button(scene, W - 132, top + 14, '닫기', close, { w: 100, h: 50, size: 19, align: 'center', color: COLOR.subtle }));
    return { top, put };
  };

  const showList = (): void => {
    const log = loadSave().bonds ?? {};
    const rows = Math.ceil(list.length / COLS);
    const cellH = Math.min(106, Math.floor((H - 24 - 146) / rows));
    const cw = Math.floor((inner - 8) / COLS);
    const opened = list.filter((b) => log[b.id] !== undefined).length;
    const { top, put } = sheet(146 + rows * cellH, who ? `${name(who)}의 인연 (${opened}/${list.length})` : `인연 이야기 (${opened}/${list.length})`);
    const note = put(text(scene, W / 2, top + 98, '', 18, COLOR.ink).setOrigin(0.5));
    const say = (msg: string, color: string = COLOR.ink) => fitText(note.setFontSize(18).setText(msg).setColor(color), inner);
    say('사연이 있는 둘이 판에서 만나면 이야기가 열려요');
    list.forEach((b, i) => {
      const x = LEFT + (i % COLS) * (cw + 8);
      const y = top + 126 + Math.floor(i / COLS) * cellH;
      const h = cellH - 8;
      const got = log[b.id];
      const fresh = got === 0;
      const cell = put(scene.add.rectangle(x, y, cw, h, fresh ? 0x5a3a10 : got ? 0x3a2a14 : 0x000000, got === undefined ? 0.28 : 0.95).setOrigin(0).setStrokeStyle(fresh ? 4 : got ? 2 : 1, got === undefined ? COLOR.line : COLOR.goldN));
      const size = Math.min(64, h - 24);
      b.pair.forEach((id, k) => {
        const face = chessmanFace(scene, id, x + 10 + k * (size + 4), y + (h - size) / 2, size, ATTR_COLORS[chessman(id).attribute]);
        for (const o of face) put(o as GameObjects.Image).setAlpha(got === undefined ? 0.35 : 1);
      });
      const tx = x + 10 + 2 * (size + 4) + 8;
      const tw = cw - (tx - x) - 8;
      put(fitText(text(scene, tx, y + h / 2 - 16, `${name(b.pair[0])} · ${name(b.pair[1])}`, 19, got === undefined ? COLOR.muted : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), tw));
      put(fitText(text(scene, tx, y + h / 2 + 16, got === undefined ? '아직 못 만남' : b.title, 17, fresh ? '#8fe0a0' : got ? COLOR.gold : COLOR.muted).setOrigin(0, 0.5), tw));
      onPress(cell.setInteractive({ useHandCursor: true }), () => {
        if (got !== undefined) return showTale(b);
        say(`${josa(name(b.pair[0]), '과', '와')} ${josa(name(b.pair[1]), '을', '를')} 함께 편성하거나, 서로 싸우게 하면 열려요`, '#ffd9a0');
      });
    });
  };

  const showTale = (b: Bond): void => {
    storeSave({ ...loadSave(), bonds: readBond(loadSave().bonds, b.id) });
    const log = loadSave().bonds ?? {};
    // 말 줄 높이를 먼저 재어 창 높이를 맞춤 (그림은 3:4)
    const says = b.lines.map(([, say]) => text(scene, 0, 0, say, 21, '#2a1a0c', { fontStyle: 'bold', lineSpacing: 4, wordWrap: { width: 470, useAdvancedWrap: true } }));
    const talk = says.reduce((n, t) => n + t.height + 34, 0);
    const gap = 16;
    const pw = (inner - gap) / 2;
    const ph = Math.min(Math.round((pw * 4) / 3), H - 24 - 80 - 78 - talk - 92);
    const h = 80 + ph + 78 + talk + 92;
    const { top, put } = sheet(h, `「${b.title}」`);
    b.pair.forEach((id, k) => {
      const x = LEFT + k * (pw + gap);
      for (const o of chessmanPortrait(scene, id, x, top + 80, pw, ph)) put(o);
      put(scene.add.rectangle(x, top + 80, pw, ph).setOrigin(0).setStrokeStyle(3, ATTR_COLORS[chessman(id).attribute]));
      put(fitText(text(scene, x + pw / 2, top + 80 + ph + 22, chessman(id).name, 21, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5), pw));
      put(fitText(text(scene, x + pw / 2, top + 80 + ph + 50, INTROS[id], 17, COLOR.muted).setOrigin(0.5), pw));
    });
    // 주고받은 말: 하나씩 떠오르고, 창을 누르면 한꺼번에
    let y = top + 80 + ph + 78;
    const bubbles = b.lines.map(([side], i) => {
      const t = says[i];
      const [w, bh] = [t.width + 36, t.height + 22];
      const x = side ? W - LEFT - 14 - w : LEFT + 14;
      const g = scene.add.graphics();
      const edge = side ? x + w : x;
      g.fillStyle(side ? 0xe6d3ae : 0xfff3d6, 1).fillRoundedRect(x, y, w, bh, 14).fillTriangle(edge, y + 12, edge, y + 34, edge + (side ? 14 : -14), y + 23);
      t.setPosition(x + 18, y + 11);
      y += bh + 12;
      return put(scene.add.container(0, 0, [g, t]).setAlpha(0));
    });
    const show = bubbles.map((o, i) => scene.tweens.add({ targets: o, alpha: 1, delay: 250 + i * 900, duration: 260 }));
    page.addAt(onPress(scene.add.rectangle(W / 2, top + h / 2, W - 24, h, 0xffffff, 0.001).setInteractive(), () => {
      show.forEach((t) => t.stop());
      bubbles.forEach((o) => o.setAlpha(1));
    }), 1);
    const rest = list.filter((x) => log[x.id] !== undefined && x !== b);
    const next = rest.find((x) => log[x.id] === 0) ?? list.slice(list.indexOf(b) + 1).find((x) => rest.includes(x)) ?? rest[0];
    const by = top + h - 80;
    put(button(scene, LEFT, by, '◀ 목록', showList, { w: next ? 180 : inner, h: 62, size: 21, align: 'center', color: COLOR.subtle }));
    if (next) put(button(scene, LEFT + 192, by, `${log[next.id] === 0 ? '새 이야기' : '다음'} 「${next.title}」 ▶`, () => showTale(next), { w: inner - 192, h: 62, size: 20, align: 'center' }));
  };

  showList();
  return c;
}
