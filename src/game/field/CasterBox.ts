import type { GameObjects, Scene } from 'phaser';
import type { Call } from '../caster';
import { thumbLayout, type Rect } from '../layout';
import { COLOR, fitText, playerColor, text } from '../theme';

/** 자막을 읽을 시간: 기본에 글자마다 조금씩 */
const READ_MS = 1900;
const LETTER_MS = 55;
/** 더 큰 일을 말한 지 이만큼 안 됐으면 작은 말은 넘김 */
const HOLD_MS = 1500;

/**
 * 중계 자막 [제안 2026-12-30]: 판 아래쪽, 전체 지도 옆 빈 자리에 한두 줄. 싸움이 시작될 때만 맨 아래 한 줄.
 * 누르는 것이 아니라서 판을 끌거나 누르는 데 걸리지 않음.
 */
export class CasterBox {
  private box: GameObjects.Container | null = null;
  private weight = 0;
  private since = 0;

  constructor(
    private scene: Scene,
    /** 지금 판이 보이는 자리 (아래 칸이 오르내리면 바뀜) */
    private board: () => Rect,
  ) {}

  /** 싸움이 시작될 때: 주사위와 결과 글을 가리지 않게 화면 맨 아래 한 줄로 */
  clash(call: Call): void {
    this.clear();
    const [w, h] = [this.scene.scale.width - 16, 46];
    const say = fitText(text(this.scene, 26, h / 2, call.say, 20, '#ffffff', { fontStyle: 'bold' }).setOrigin(0, 0.5), w - 40);
    this.put(call, [say], 8, this.scene.scale.height - h - 8, w, h);
  }

  /** left: 굴리기 단추가 왼쪽이면 전체 지도가 오른쪽이라 자막은 왼쪽 */
  show(call: Call, left: boolean): void {
    const now = this.scene.time.now;
    if (this.box && call.weight < this.weight && now - this.since < HOLD_MS) return;
    this.clear();
    const board = this.board();
    const { mini, drum } = thumbLayout(board, left);
    // 굴리기 북 자리는 비워 둠
    const w = board.w - mini.w - drum.w - 40;
    const head = text(this.scene, 24, 10, '중계', 17, COLOR.gold, { fontStyle: 'bold' });
    const say = text(this.scene, 24, 34, call.say, 20, call.weight >= 4 ? '#ffe08a' : '#ffffff', { fontStyle: 'bold', lineSpacing: 4, wordWrap: { width: w - 40, useAdvancedWrap: true } });
    const h = 34 + say.height + 12;
    this.put(call, [head, say], left ? drum.x + drum.w + 8 : mini.x + mini.w + 8, mini.y + mini.h - h, w, h);
  }

  private put(call: Call, words: GameObjects.GameObject[], x: number, y: number, w: number, h: number): void {
    this.weight = call.weight;
    this.since = this.scene.time.now;
    const g = this.scene.add.graphics();
    g.fillStyle(0x140c06, 0.88).fillRoundedRect(0, 0, w, h, 10);
    g.lineStyle(2, call.weight >= 4 ? COLOR.goldN : 0x8a6a34, 1).strokeRoundedRect(0, 0, w, h, 10);
    g.fillStyle(call.player === null ? COLOR.goldN : playerColor(call.player), 1).fillRoundedRect(8, 9, 7, h - 18, 3);
    const c = this.scene.add.container(x, y + 10, [g, ...words]).setDepth(640).setAlpha(0);
    this.box = c;
    this.scene.tweens.add({ targets: c, alpha: 1, y, duration: 160 });
    this.scene.tweens.add({ targets: c, alpha: 0, delay: READ_MS + call.say.length * LETTER_MS, duration: 260, onComplete: () => this.box === c && this.clear() });
  }

  clear(): void {
    if (!this.box) return;
    this.scene.tweens.killTweensOf(this.box);
    this.box.destroy();
    this.box = null;
  }
}
