import { GameObjects, Scene } from 'phaser';
import { calm } from './calm';
import { onBack } from './backKey';
import { assetId } from './assets';
import { lateImage, leather, sceneArt } from './chrome';
import { haptics } from './device';
import { QUIZ_SIZE, loadQuizBest, makeQuiz, quizGrade, storeQuizBest, type QuizItem } from './quiz';
import { sfx } from './sfx';
import { dress, sharpest, wantSharp } from './sharpArt';
import { COLOR, button, fitText, mix, onPress, text } from './theme';

const LEFT = 24;
const GOOD = 0x2f7d5a;
const BAD = 0x8a3a2a;
const PAPER = 0xfdf1d2;
const INK = '#3a2414';
/** 문제를 내는 사람: 기억 서기관 카시우스 */
const HOST = 'cassius';
const TOP = 104;
/** 아래 단추 자리 */
const FOOT = 100;

/**
 * 규칙 퀴즈 [제안 2026-12-29, 화면은 2026-12-31 다시 짬]: 서기관이 종이에 적힌 문제를 들어 보이고, 답 넷은 엄지 자리에.
 * 맞든 틀리든 종이가 까닭으로 바뀜. 열 문제를 풀면 틀린 것만 모아 다시 보여 줌
 */
export class QuizScene extends Scene {
  private items: QuizItem[] = [];
  /** 지금 몇 번째 문제 */
  private at = 0;
  /** 문제마다 고른 답 (아직이면 없음) */
  private picks: number[] = [];
  private page!: GameObjects.Container;
  private host: GameObjects.Image | null = null;
  /** 서기관이 서는 자리 (화면마다 다름) */
  private spot = { x: 130, y: 700, h: 420 };

  constructor() {
    super('quiz');
  }

  create(): void {
    const { width: W, height: H } = this.scale;
    leather(this, 0, 0, W, H);
    sceneArt(this, 'screen-bg-chronicle', 0xd8ccd0);
    this.add.graphics().fillGradientStyle(0x0c0604, 0x0c0604, 0x0c0604, 0x0c0604, 0, 0, 0.88, 0.88).fillRect(0, H * 0.4, W, H * 0.6);
    const host = sharpest(this, assetId.piece(HOST));
    this.host = lateImage(this, host, (img) => this.place(img));
    wantSharp(this, assetId.piece(HOST), (big) => this.host?.active && this.host.visible && dress(this.host, big));
    this.add.rectangle(0, 0, W, 68, 0x1a0e08, 0.92).setOrigin(0);
    this.add.rectangle(0, 68, W, 3, COLOR.goldN, 0.8).setOrigin(0);
    onBack(this, () => this.scene.start('guide'));
    button(this, 12, 8, '◀ 규칙', () => this.scene.start('guide'), { w: 130, h: 52, color: COLOR.subtle, align: 'center', size: 19 });
    text(this, 160, 35, '규칙 퀴즈', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
    this.page = this.add.container(0, 0);
    this.begin();
  }

  private place(img: GameObjects.Image): void {
    img.setOrigin(0.5, 1).setScale(this.spot.h / img.height).setPosition(this.spot.x, this.spot.y);
  }

  private stand(x: number, y: number, h: number): void {
    this.spot = { x, y, h };
    if (!this.host) return;
    this.tweens.killTweensOf(this.host);
    this.host.setAngle(0);
    if (this.textures.exists(assetId.piece(HOST))) this.place(this.host);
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

  /** 지금까지 이어서 맞힌 수 */
  private combo(): number {
    let n = 0;
    for (let i = this.picks.length - 1; i >= 0 && this.picks[i] === this.items[i].right; i--) n++;
    return n;
  }

  /** 서기관 쪽으로 꼬리가 난 종이 */
  private paper(x: number, y: number, w: number, h: number, tail: number, edge: number): GameObjects.Graphics {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x + 3, y + 8, w, h, 22);
    g.fillStyle(edge, 1).fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 25).fillTriangle(x + 4, tail - 24, x + 4, tail + 24, x - 34, tail + 10);
    g.fillStyle(PAPER, 1).fillRoundedRect(x, y, w, h, 22).fillTriangle(x + 6, tail - 17, x + 6, tail + 17, x - 24, tail + 9);
    g.lineStyle(2, 0xc9a86a, 0.7).strokeRoundedRect(x + 9, y + 9, w - 18, h - 18, 15);
    return g;
  }

  private draw(fresh = true): void {
    this.page.removeAll(true);
    if (this.at >= this.items.length) return this.drawResult();
    const { width: W, height: H } = this.scale;
    const add = <T extends GameObjects.GameObject>(o: T): T => (this.page.add(o), o);
    const inner = W - LEFT * 2;
    const it = this.items[this.at];
    const picked = this.picks[this.at];
    const done = picked !== undefined;
    const ok = picked === it.right;

    // 몇 번째인지: 맞힌 것은 초록, 틀린 것은 붉은색, 지금 문제는 금빛
    add(text(this, W - LEFT, 35, `${this.at + 1} / ${this.items.length}`, 26, COLOR.ink, { fontStyle: '900' }).setOrigin(1, 0.5));
    const bw = (inner - 6 * (this.items.length - 1)) / this.items.length;
    const bar = add(this.add.graphics());
    this.items.forEach((q, i) => {
      const p = this.picks[i];
      bar.fillStyle(0x1a0e08, 0.8).fillRoundedRect(LEFT + i * (bw + 6) - 1, 80, bw + 2, 14, 7);
      bar.fillStyle(p !== undefined ? (p === q.right ? 0x5cc07a : 0xd05a4a) : i === this.at ? COLOR.goldN : 0x5a4632, 1).fillRoundedRect(LEFT + i * (bw + 6), 81, bw, 12, 6);
    });

    // 답 넷: 엄지 자리, 아래에서부터 쌓음
    const labels = it.options.map((o) => text(this, 0, 0, o, 23, '#ffffff', { wordWrap: { width: inner - 100, useAdvancedWrap: true }, lineSpacing: 5, fontStyle: '800' }).setOrigin(0, 0.5));
    const tall = labels.map((t) => Math.max(84, t.height + 32));
    let y = H - FOOT - 14 - tall.reduce((a, b) => a + b + 12, -12);
    const stage = y - 18;
    it.options.forEach((_, i) => {
      const h = tall[i];
      const right = done && i === it.right;
      const wrong = done && i === picked && !right;
      const base = right ? GOOD : wrong ? BAD : 0x3a2416;
      const box = add(this.add.container(LEFT, y));
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.4).fillRoundedRect(1, 6, inner, h, 20);
      g.fillStyle(right || wrong ? 0xffe9a8 : COLOR.brass, 1).fillRoundedRect(-2, -2, inner + 4, h + 4, 22);
      g.fillStyle(base, 1).fillRoundedRect(1, 1, inner - 2, h - 2, 19);
      g.fillStyle(mix(base, 0xffffff, 0.14), 1).fillRoundedRect(5, 5, inner - 10, h * 0.42, { tl: 16, tr: 16, bl: 6, br: 6 });
      g.fillStyle(0x1a0e08, 1).fillCircle(46, h / 2, 27).fillStyle(right ? 0x9be37a : wrong ? 0xff9a8a : COLOR.goldN, 1).fillCircle(46, h / 2, 23);
      box.add([g, text(this, 46, h / 2, right ? '○' : wrong ? '×' : `${i + 1}`, 26, '#2a1608', { fontStyle: '900' }).setOrigin(0.5), labels[i].setPosition(88, h / 2)]);
      if (done && !right && !wrong) box.setAlpha(0.42);
      if (!done) {
        const hit = this.add.rectangle(0, 0, inner, h, 0xffffff, 0.001).setOrigin(0);
        box.add(onPress(hit.setInteractive({ useHandCursor: true }), () => this.pick(i)));
        if (fresh && !calm()) this.tweens.add({ targets: box.setAlpha(0).setX(LEFT + 46), x: LEFT, alpha: 1, duration: 220, delay: 90 + i * 55, ease: 'Cubic.easeOut' });
      } else if (right && !calm()) this.tweens.add({ targets: box, scaleX: 1.02, scaleY: 1.06, x: LEFT - inner * 0.01, y: y - h * 0.03, duration: 110, yoyo: true });
      y += h + 12;
    });

    // 무대: 왼쪽에 서기관, 오른쪽에 종이
    const room = stage - TOP;
    const tallHost = Math.min(room - 40, 590);
    if (fresh) this.stand(132, stage + 6, tallHost);
    const px = 262;
    const pw = W - LEFT - px;
    const parts: { o: GameObjects.Text | GameObjects.Image; h: number }[] = [];
    const say = (s: string, size: number, color: string, weight: string, gap = 0) => {
      const t = text(this, px + pw / 2, 0, s, size, color, { fontStyle: weight, align: 'center', wordWrap: { width: pw - 48, useAdvancedWrap: true }, lineSpacing: 8 }).setOrigin(0.5, 0);
      parts.push({ o: t, h: t.height + gap });
    };
    if (done) {
      const n = this.combo();
      say(ok ? (n > 1 ? `맞았어요! ${n}번 연속` : '맞았어요!') : '아쉬워요', 32, ok ? '#23724c' : '#a8382a', '900', 16);
      say(it.why, 24, INK, '700');
    } else {
      const pic = it.image && this.textures.exists(it.image) ? it.image : null;
      if (pic) {
        const img = this.add.image(px + pw / 2, 0, pic).setOrigin(0.5, 0);
        img.setScale(Math.min(210 / img.width, Math.min(270, room * 0.42) / img.height));
        parts.push({ o: img, h: img.displayHeight + 18 });
      }
      say(it.ask, 29, INK, '900');
    }
    const ph = Math.max(210, parts.reduce((a, p) => a + p.h, 0) + 56);
    const py = Math.max(TOP + 4, TOP + (room - ph) * 0.42);
    const sheet = add(this.add.container(0, 0, [this.paper(px, py, pw, ph, Math.min(py + ph - 44, stage - tallHost * 0.74), done ? (ok ? 0x3f9a6a : 0xc0503a) : 0xb8862f)]));
    let cy = py + (ph - parts.reduce((a, p) => a + p.h, 0)) / 2;
    for (const p of parts) {
      sheet.add(p.o.setY(cy));
      cy += p.h;
    }
    if (!calm()) {
      const [ox, oy] = [px, py + ph / 2];
      this.tweens.add({ targets: sheet.setScale(0.9).setPosition(ox * 0.1, oy * 0.1).setAlpha(0.2), scale: 1, x: 0, y: 0, alpha: 1, duration: 200, ease: 'Back.easeOut' });
    }

    const by = H - FOOT + 4;
    const half = (inner - 12) / 2;
    if (!done) return void add(text(this, W / 2, H - FOOT / 2, '맞다고 생각하는 답을 누르세요', 21, '#e8c98a', { fontStyle: '700' }).setOrigin(0.5));
    if (it.find) add(button(this, LEFT, by, '안내에서 보기', () => this.openGuide(it.find!), { w: half - 60, h: 76, size: 21, align: 'center', color: COLOR.subtle }));
    add(button(this, it.find ? LEFT + half - 48 : LEFT, by, this.at + 1 < this.items.length ? '다음 문제 ▶' : '결과 보기 ▶', () => this.next(), { w: it.find ? half + 60 : inner, h: 76, size: 27, align: 'center' }));
  }

  private pick(i: number): void {
    if (this.picks[this.at] !== undefined) return;
    this.picks[this.at] = i;
    const ok = i === this.items[this.at].right;
    if (ok) sfx.drum(this);
    else sfx.clack(this, 0.8);
    haptics.buzz(15);
    this.draw(false);
    // 맞히면 폴짝, 틀리면 갸웃
    if (!this.host || calm()) return;
    if (ok) this.tweens.add({ targets: this.host, y: this.spot.y - 34, duration: 150, yoyo: true, repeat: 1, ease: 'Sine.easeOut' });
    else this.tweens.add({ targets: this.host, angle: -5, duration: 220, yoyo: true, hold: 260, ease: 'Sine.easeInOut' });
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
    // 틀린 문제가 적으면 서기관을 크게
    const missed = this.items.filter((q, i) => this.picks[i] !== q.right);
    const listH = 52 + missed.length * 100;
    const foot = H - FOOT;
    const stage = Math.max(TOP + 300, Math.min(foot - listH - 24, TOP + 760));
    const room = stage - TOP;
    this.stand(136, stage, Math.min(room - 10, 560));
    const px = 272;
    const pw = W - LEFT - px;
    const ph = Math.min(room - 40, 330);
    const py = TOP + 10 + (room - ph) * 0.35;
    const cx = px + pw / 2;
    add(this.paper(px, py, pw, ph, py + ph * 0.45, 0xb8862f));
    add(text(this, cx, py + 42, `${QUIZ_SIZE}문제 중`, 22, '#7a5a34', { fontStyle: '800' }).setOrigin(0.5));
    const big = add(text(this, cx, py + ph * 0.42, `${right}개`, 92, right >= 8 ? '#23724c' : right >= 5 ? '#a86a14' : '#a8382a', { fontStyle: '900' }).setOrigin(0.5));
    add(text(this, cx, py + ph - 88, quizGrade(right), 24, INK, { fontStyle: '900', align: 'center', wordWrap: { width: pw - 44, useAdvancedWrap: true }, lineSpacing: 5 }).setOrigin(0.5));
    add(text(this, cx, py + ph - 32, `가장 많이 맞힌 수 ${loadQuizBest() ?? right}개`, 19, '#7a5a34', { fontStyle: '700' }).setOrigin(0.5));
    if (!calm()) this.tweens.add({ targets: big.setScale(2.2).setAlpha(0), scale: 1, alpha: 1, duration: 260, ease: 'Cubic.easeIn' });

    // 틀린 문제: 누르면 안내에서 그 부분을
    let y = stage + 20;
    const head = missed.length ? '다시 볼 문제 · 누르면 안내에서 찾아 줘요' : '틀린 문제가 없어요. 다음에는 다른 문제가 나와요.';
    add(fitText(text(this, LEFT + 4, y, head, 21, '#e8c98a', { fontStyle: '800' }), inner));
    y += 40;
    const rh = Math.min(100, Math.floor((foot - 8 - y) / Math.max(1, missed.length)));
    const g = add(this.add.graphics());
    for (const q of missed) {
      g.fillStyle(0x2a1a10, 0.94).fillRoundedRect(LEFT, y, inner, rh - 8, 14).lineStyle(2, COLOR.brass, 0.8).strokeRoundedRect(LEFT, y, inner, rh - 8, 14);
      if (q.find) add(onPress(this.add.rectangle(LEFT, y, inner, rh - 8, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }), () => this.openGuide(q.find!)));
      const mid = y + (rh - 8) / 2;
      const gap = Math.min(18, rh / 5);
      add(fitText(text(this, LEFT + 18, mid - gap, q.ask.replaceAll('\n', ' '), 19, COLOR.ink).setOrigin(0, 0.5), inner - 64, 17));
      add(fitText(text(this, LEFT + 18, mid + gap, q.options[q.right], 21, '#9be37a', { fontStyle: '800' }).setOrigin(0, 0.5), inner - 64, 17));
      if (q.find) add(text(this, W - LEFT - 16, mid, '▸', 24, COLOR.gold).setOrigin(1, 0.5));
      y += rh;
    }
    const half = (inner - 12) / 2;
    add(button(this, LEFT, foot + 4, '규칙 안내로', () => this.scene.start('guide'), { w: half - 60, h: 76, size: 21, align: 'center', color: COLOR.subtle }));
    add(button(this, LEFT + half - 48, foot + 4, '새 문제 풀기 ▶', () => this.begin(), { w: half + 60, h: 76, size: 27, align: 'center' }));
  }
}
