import { GameObjects, Scene } from 'phaser';
import { onBack } from './backKey';
import { haptics } from './device';
import { QUIZ_SIZE, loadQuizBest, makeQuiz, quizGrade, storeQuizBest, type QuizItem } from './quiz';
import { sfx } from './sfx';
import { COLOR, button, fitText, onPress, text } from './theme';

const LEFT = 24;
const GOOD = 0x2f7d5a;
const BAD = 0x8a3a2a;

/** 규칙 퀴즈 [제안 2026-12-29]: 네 답 가운데 하나를 고르고, 맞든 틀리든 까닭을 보여 줌. 열 문제를 풀면 틀린 것만 모아 다시 보여 줌 */
export class QuizScene extends Scene {
  private items: QuizItem[] = [];
  /** 지금 몇 번째 문제 */
  private at = 0;
  /** 문제마다 고른 답 (아직이면 없음) */
  private picks: number[] = [];
  private page!: GameObjects.Container;

  constructor() {
    super('quiz');
  }

  create(): void {
    const { width: W, height: H } = this.scale;
    this.add.rectangle(0, 0, W, H, COLOR.bg).setOrigin(0);
    onBack(this, () => this.scene.start('guide'));
    button(this, 12, 12, '◀ 규칙', () => this.scene.start('guide'), { w: 130, h: 52, color: COLOR.subtle, align: 'center', size: 19 });
    text(this, 160, 38, '규칙 퀴즈', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
    this.page = this.add.container(0, 0);
    this.begin();
  }

  private begin(): void {
    this.items = makeQuiz(Date.now() % 1_000_000_007);
    this.at = 0;
    this.picks = [];
    this.draw();
  }

  private rights(): number {
    return this.picks.filter((p, i) => p === this.items[i].right).length;
  }

  private draw(): void {
    this.page.removeAll(true);
    if (this.at >= this.items.length) return this.drawResult();
    const { width: W, height: H } = this.scale;
    const add = <T extends GameObjects.GameObject>(o: T): T => (this.page.add(o), o);
    const inner = W - LEFT * 2;
    const it = this.items[this.at];
    const picked = this.picks[this.at];
    const done = picked !== undefined;

    // 몇 번째인지: 맞힌 것은 초록, 틀린 것은 붉은색, 지금 문제는 금빛
    add(text(this, W - LEFT, 38, `${this.at + 1} / ${this.items.length}`, 24, COLOR.ink, { fontStyle: '900' }).setOrigin(1, 0.5));
    const bw = (inner - 6 * (this.items.length - 1)) / this.items.length;
    this.items.forEach((q, i) => {
      const p = this.picks[i];
      add(this.add.rectangle(LEFT + i * (bw + 6), 78, bw, 10, p !== undefined ? (p === q.right ? 0x5cc07a : 0xd05a4a) : i === this.at ? COLOR.goldN : 0x4a3826).setOrigin(0));
    });

    // 문제
    let y = 108;
    const pic = it.image && this.textures.exists(it.image) ? it.image : null;
    const tx = LEFT + 20 + (pic ? 120 : 0);
    const ask = text(this, tx, 0, it.ask, 25, COLOR.ink, { fontStyle: 'bold', wordWrap: { width: W - LEFT - 20 - tx, useAdvancedWrap: true }, lineSpacing: 8 });
    const ah = Math.max(pic ? 136 : 104, ask.height + 44);
    add(this.add.rectangle(LEFT, y, inner, ah, COLOR.panelDark).setOrigin(0).setStrokeStyle(2, COLOR.brass));
    if (pic) {
      const img = add(this.add.image(LEFT + 72, y + ah / 2, pic));
      img.setScale(Math.min(100 / img.width, 100 / img.height));
    }
    add(ask.setY(y + (ah - ask.height) / 2));
    y += ah + 18;

    // 답 넷
    it.options.forEach((o, i) => {
      const t = text(this, LEFT + 66, 0, o, 21, COLOR.ink, { wordWrap: { width: inner - 86, useAdvancedWrap: true }, lineSpacing: 5, fontStyle: 'bold' });
      const h = Math.max(76, t.height + 30);
      const right = done && i === it.right;
      const wrong = done && i === picked && !right;
      const box = add(this.add.rectangle(LEFT, y, inner, h, right ? GOOD : wrong ? BAD : COLOR.panel).setOrigin(0).setStrokeStyle(right || wrong ? 4 : 2, right || wrong ? COLOR.goldN : COLOR.line));
      add(text(this, LEFT + 34, y + h / 2, right ? '○' : wrong ? '×' : `${i + 1}`, 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
      add(t.setY(y + (h - t.height) / 2));
      if (done && !right && !wrong) t.setAlpha(0.5);
      if (!done) onPress(box.setInteractive({ useHandCursor: true }), () => this.pick(i));
      y += h + 10;
    });
    if (!done) return void add(text(this, W / 2, y + 30, '맞다고 생각하는 답을 누르세요', 19, COLOR.muted).setOrigin(0.5));

    // 까닭
    const ok = picked === it.right;
    y += 8;
    add(text(this, LEFT + 4, y, ok ? '맞았어요!' : '아쉬워요', 27, ok ? '#9be37a' : '#ff9a8a', { fontStyle: '900' }));
    add(text(this, LEFT + 4, y + 44, it.why, 20, COLOR.ink, { wordWrap: { width: inner - 8, useAdvancedWrap: true }, lineSpacing: 7 }));
    const by = H - 96;
    const half = (inner - 12) / 2;
    if (it.find) add(button(this, LEFT, by, '안내에서 보기', () => this.openGuide(it.find!), { w: half, h: 72, size: 21, align: 'center', color: COLOR.subtle }));
    add(button(this, it.find ? LEFT + half + 12 : LEFT, by, this.at + 1 < this.items.length ? '다음 문제 ▶' : '결과 보기 ▶', () => this.next(), { w: it.find ? half : inner, h: 72, size: 22, align: 'center' }));
  }

  private pick(i: number): void {
    if (this.picks[this.at] !== undefined) return;
    this.picks[this.at] = i;
    if (i === this.items[this.at].right) sfx.drum(this);
    else sfx.clack(this, 0.8);
    haptics.buzz(15);
    this.draw();
  }

  private next(): void {
    this.at += 1;
    if (this.at >= this.items.length) {
      storeQuizBest(this.rights());
      sfx.horn(this, this.rights() >= 8);
    }
    this.draw();
  }

  /** 규칙 안내를 위에 띄워 그 부분을 찾아 줌 (닫으면 보던 문제 그대로) */
  private openGuide(query: string): void {
    this.scene.pause();
    this.scene.launch('guide', { from: 'quiz', query });
  }

  private drawResult(): void {
    const { width: W, height: H } = this.scale;
    const add = <T extends GameObjects.GameObject>(o: T): T => (this.page.add(o), o);
    const inner = W - LEFT * 2;
    const right = this.rights();
    add(this.add.rectangle(LEFT, 92, inner, 190, COLOR.panelDark).setOrigin(0).setStrokeStyle(2, COLOR.brass));
    add(text(this, W / 2, 154, `${QUIZ_SIZE}문제 중 ${right}개 맞힘`, 40, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    add(text(this, W / 2, 208, quizGrade(right), 23, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
    add(text(this, W / 2, 248, `가장 많이 맞힌 수 ${loadQuizBest() ?? right}개`, 18, COLOR.muted).setOrigin(0.5));

    // 틀린 문제: 누르면 안내에서 그 부분을
    const missed = this.items.filter((q, i) => this.picks[i] !== q.right);
    let y = 304;
    add(text(this, LEFT + 4, y, missed.length ? '다시 볼 문제 · 누르면 안내에서 찾아 줘요' : '틀린 문제가 없어요. 다음에는 다른 문제가 나와요.', 19, COLOR.muted, { fontStyle: 'bold' }));
    y += 38;
    const room = H - 116 - y;
    const rh = Math.min(112, Math.floor(room / Math.max(1, missed.length)));
    for (const q of missed) {
      const box = add(this.add.rectangle(LEFT, y, inner, rh - 8, COLOR.panel).setOrigin(0).setStrokeStyle(1, COLOR.line));
      if (q.find) onPress(box.setInteractive({ useHandCursor: true }), () => this.openGuide(q.find!));
      const mid = y + (rh - 8) / 2;
      const gap = Math.min(18, rh / 5);
      add(fitText(text(this, LEFT + 16, mid - gap, q.ask.replaceAll('\n', ' '), 18, COLOR.muted).setOrigin(0, 0.5), inner - 56, 17));
      add(fitText(text(this, LEFT + 16, mid + gap, q.options[q.right], 20, '#9be37a', { fontStyle: 'bold' }).setOrigin(0, 0.5), inner - 56, 17));
      if (q.find) add(text(this, W - LEFT - 14, mid, '▸', 22, COLOR.gold).setOrigin(1, 0.5));
      y += rh;
    }
    const half = (inner - 12) / 2;
    add(button(this, LEFT, H - 96, '규칙 안내로', () => this.scene.start('guide'), { w: half, h: 72, size: 21, align: 'center', color: COLOR.subtle }));
    add(button(this, LEFT + half + 12, H - 96, '새 문제 풀기 ▶', () => this.begin(), { w: half, h: 72, size: 22, align: 'center' }));
  }
}
