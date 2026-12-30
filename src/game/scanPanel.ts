import type { GameObjects, Scene } from 'phaser';
import { SCAN_QUIET, scanCode } from '../net/scan-code';
import { shareText } from './device';
import { BAD, GOOD, LEFT, frame } from './formationFrame';
import { COLOR, button, fitText, text } from './theme';

/** 종이색 바탕과 짙은 밤색 칸 (카메라가 읽기에 충분히 뚜렷함) */
const PAPER = 0xfffaf0;
const INK = 0x1c0f06;

/** 카메라로 비추면 주소가 열리는 네모 무늬. 가운데가 cx, 위가 y. 주소가 너무 길면 null */
export function scanSquare(scene: Scene, cx: number, y: number, size: number, url: string): GameObjects.GameObject[] | null {
  const code = scanCode(url);
  if (!code) return null;
  // 칸이 번지지 않게 정수 크기로, 남는 만큼은 둘레 여백으로
  const cell = Math.max(1, Math.floor(size / (code.length + SCAN_QUIET * 2)));
  const from = Math.floor((size - cell * code.length) / 2);
  const left = Math.round(cx - size / 2);
  const g = scene.add.graphics().fillStyle(INK, 1);
  code.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (!row[i]) continue;
      let run = 1;
      while (row[i + run]) run += 1;
      g.fillRect(left + from + i * cell, Math.round(y) + from + j * cell, run * cell, cell);
      i += run;
    }
  });
  return [scene.add.rectangle(left, Math.round(y), size, size, PAPER).setOrigin(0).setStrokeStyle(4, COLOR.goldN), g];
}

/** 게임 주소 */
export const GAME_SITE = 'https://h0623-dev.github.io/dice-board-rpg/';

export interface ScanOptions {
  title: string;
  /** 무엇이 열리는지 (「이 편성이 열려요」) */
  opens: string;
  url: string;
  /** 「주소 보내기」를 눌렀을 때 함께 보낼 말 */
  share: { title: string; body: string };
  depth?: number;
  onClose?: () => void;
}

/** 옆 사람에게 창 [제안 2026-12-30]: 무늬를 보여 주고, 멀리 있는 사람에게는 주소를 보냄 */
export function scanPanel(scene: Scene, o: ScanOptions): GameObjects.Container {
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const size = 560;
  const { c, top } = frame(scene, 84 + size + 176, o.title, () => o.onClose?.());
  if (o.depth) c.setDepth(o.depth);
  const drawn = scanSquare(scene, W / 2, top + 84, size, o.url);
  c.add(drawn ?? [text(scene, W / 2, top + 84 + size / 2, '주소가 길어 무늬로 만들 수 없어요', 22, BAD, { fontStyle: 'bold' }).setOrigin(0.5)]);
  const y = top + 84 + size;
  const say = text(scene, W / 2, y + 40, drawn ? `옆 사람 휴대폰의 카메라로 비추면 ${o.opens}` : '아래 단추로 주소를 보내 주세요', 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
  c.add(fitText(say, inner));
  c.add(
    button(scene, LEFT, y + 80, '멀리 있는 사람에게 주소 보내기 ↗', () => {
      void shareText(o.share.title, o.share.body, o.url).then((how) => {
        if (!say.active || how === 'shared') return;
        fitText(say.setScale(1).setText(how === 'copied' ? '주소를 복사했어요. 대화방에 붙여 넣으세요' : '보내지 못했어요').setColor(how === 'copied' ? GOOD : BAD), inner);
      });
    }, { w: inner, h: 68, size: 21, align: 'center', color: 0x1f5a6a, onRelease: true }),
  );
  return c;
}
