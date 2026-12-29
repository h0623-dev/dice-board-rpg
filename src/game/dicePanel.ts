import type { GameObjects, Scene } from 'phaser';
import { DICE_SKINS, achievements, diceSkin, openDice, withDie, STORY_MAPS } from '../rules';
import { haptics } from './device';
import { DieView } from './field/Dice';
import { loadSave, storeSave } from './save';
import { COLOR, button, fitText, onPress, text } from './theme';

const LEFT = 36;
const COLS = 4;
const CELL_H = 152;
const mapIds = STORY_MAPS.map((m) => m.id);
const roll = (n: number) => 1 + Math.floor(Math.random() * n);

/** 「○○ 주사위 · 14가지 중 3가지 열림」 */
export function diceLine(): string {
  const save = loadSave();
  return `내 주사위 · ${diceSkin(save.die).name} (${openDice(save, mapIds).length}/${DICE_SKINS.length})`;
}

/**
 * 주사위 꾸미기 창 [제안 2026-12-29]: 열린 주사위를 누르면 바로 바뀌고 위에서 굴려 보임. 잠긴 것은 누르면 여는 법.
 * 위의 큰 주사위를 누르면 그냥 굴려 볼 수 있음 (판과 상관없음)
 */
export function dicePanel(scene: Scene, onClose: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  const rows = Math.ceil(DICE_SKINS.length / COLS);
  const h = 276 + rows * CELL_H;
  const top = Math.max(12, (H - h) / 2);
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, top + h / 2, W - 28, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(985);
  const close = () => {
    c.destroy();
    onClose();
  };
  shade.on('pointerdown', close);
  c.add(text(scene, LEFT, top + 38, '내 주사위', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));

  let show = scene.add.container(0, 0);
  let grid = scene.add.container(0, 0);
  const note = text(scene, W / 2, top + 238, '', 18, COLOR.ink).setOrigin(0.5);
  c.add([show, grid, note]);
  const say = (msg: string, color: string = COLOR.ink) => fitText(note.setFontSize(18).setText(msg).setColor(color), inner);

  /** 위의 큰 주사위 둘 (6면체 · 4면체) */
  const preview = () => {
    show.destroy();
    show = scene.add.container(0, 0);
    c.add(show);
    const skin = diceSkin(loadSave().die);
    const dice = [new DieView(scene, W / 2 - 74, top + 150, 88, 6, skin), new DieView(scene, W / 2 + 74, top + 150, 88, 4, skin)];
    show.add(dice);
    let busy = false;
    const go = () => {
      if (busy) return;
      busy = true;
      haptics.buzz(15);
      void Promise.all(dice.map((d, i) => d.tumble(roll(d.sides), 700 + i * 160, 60, i === 0))).then(() => (busy = false));
    };
    show.add(onPress(scene.add.rectangle(W / 2, top + 150, 300, 120, 0xffffff, 0.001).setInteractive({ useHandCursor: true }), go));
    return go;
  };

  const draw = () => {
    grid.destroy();
    grid = scene.add.container(0, 0);
    c.add(grid);
    const save = loadSave();
    const open = openDice(save, mapIds);
    const feats = new Map(achievements(save, mapIds).map((a) => [a.id, a]));
    const mine = diceSkin(save.die).id;
    const cw = Math.floor((inner - (COLS - 1) * 8) / COLS);
    DICE_SKINS.forEach((d, i) => {
      const x = LEFT + (i % COLS) * (cw + 8);
      const y = top + 264 + Math.floor(i / COLS) * CELL_H;
      const got = open.includes(d.id);
      const on = d.id === mine;
      const feat = d.feat ? feats.get(d.feat) : undefined;
      const cell = scene.add.rectangle(x, y, cw, CELL_H - 8, on ? 0x5a3a10 : 0x000000, on ? 0.95 : 0.28).setOrigin(0).setStrokeStyle(on ? 4 : got ? 2 : 1, got ? COLOR.goldN : COLOR.line);
      grid.add(cell);
      grid.add(new DieView(scene, x + cw / 2, y + 42, 52, 6, d).face(5).setAlpha(got ? 1 : 0.4));
      grid.add(fitText(text(scene, x + cw / 2, y + 92, d.name, 19, got ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), cw - 10));
      const state = on ? '쓰는 중' : got ? '고르기' : `잠김 ${feat?.now ?? 0}/${feat?.goal ?? 1}`;
      grid.add(text(scene, x + cw / 2, y + 120, state, 17, on ? '#8fe0a0' : COLOR.muted).setOrigin(0.5));
      onPress(cell.setInteractive({ useHandCursor: true }), () => {
        if (!got) return say(`잠긴 주사위예요. 칭호 「${feat?.name}」 · ${feat?.how}`, '#ffd9a0');
        if (!on) {
          storeSave(withDie(loadSave(), d.id, mapIds));
          draw();
        }
        preview()();
        say(`${d.name} 주사위 — ${d.feat ? `칭호 「${feat?.name}」 덕분에 열렸어요` : '처음부터 쓰는 주사위예요'}`);
      });
    });
  };
  preview();
  draw();
  say('칭호를 얻을 때마다 하나씩 열려요. 모양만 바뀌고 눈은 같아요');
  return c;
}
