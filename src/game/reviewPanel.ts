import type { GameObjects, Scene } from 'phaser';
import { legalActions, playerDistance, replayStateAt, type ReplayRecord, type ReviewFinding } from '../rules';
import { choiceText } from './advice';
import { reviewed, runReview, type ReviewResult } from './reviewRun';
import { COLOR, button, fitText, playerColor, text } from './theme';

const LEFT = 40;
const CARD = 166;
const HEAD = 204;

/**
 * 「되짚기」 창 [제안 2026-12-28]: 끝난 판에서 한 자리가 고른 수를 셈해 가장 아쉬웠던 수를 보여 줌.
 * seat가 null이면 누구의 수를 볼지 먼저 고름. onTry가 없으면 「여기부터 두기」를 내지 않음.
 */
export function reviewPanel(scene: Scene, r: ReplayRecord, o: { seat: number | null; mine: number | null; onTry: ((at: number, seat: number) => void) | null; onClose: () => void }): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  let stop: () => void = () => undefined;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade]).setDepth(985);
  const close = () => {
    c.destroy();
    o.onClose();
  };
  shade.on('pointerdown', close);
  c.once('destroy', () => stop());
  let body = scene.add.container(0, 0);

  /** 창 바탕·머리글·자리 고르기를 그리고 아래 내용 자리의 위 끝을 돌려줌 */
  const frame = (seat: number | null, content: number): number => {
    const h = HEAD + content + 24;
    const top = Math.max(12, (H - h) / 2);
    body.destroy();
    body = scene.add.container(0, 0);
    c.add(body);
    body.add(scene.add.rectangle(W / 2, top + h / 2, W - 32, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive());
    body.add(text(scene, LEFT, top + 38, '되짚기', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    body.add(button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
    body.add(fitText(text(scene, LEFT, top + 86, '다른 수를 뒀다면 1위를 했을 확률과 견줘, 이 판에서 가장 아쉬웠던 수를 찾아요', 18, COLOR.ink).setOrigin(0, 0.5), inner));
    const n = r.players.length;
    const cw = Math.floor((inner - 8 * (n - 1)) / n);
    r.players.forEach((p, i) => {
      const x = LEFT + i * (cw + 8);
      const on = i === seat;
      body.add(button(scene, x, top + 114, `${p.name}${i === o.mine && n <= 4 ? ' (나)' : ''}`, () => !on && show(i), { w: cw, h: 54, size: n > 4 ? 17 : 19, align: 'center', color: on ? 0x2f7d5a : COLOR.subtle }));
      body.add(scene.add.rectangle(x + 10, top + 172, cw - 20, 5, playerColor(i)).setOrigin(0));
    });
    return top + HEAD;
  };

  const show = (seat: number): void => {
    stop();
    stop = () => undefined;
    const got = reviewed(r, seat);
    if (got) return result(seat, got);
    const y = frame(seat, 120);
    const label = text(scene, W / 2, y + 22, `${r.players[seat].name}의 수를 살피는 중…`, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
    const bar = scene.add.rectangle(LEFT, y + 52, 3, 18, COLOR.goldN).setOrigin(0);
    body.add([label, scene.add.rectangle(LEFT, y + 52, inner, 18, 0x000000, 0.45).setOrigin(0), bar]);
    body.add(text(scene, W / 2, y + 96, '긴 판은 1~2분 걸려요. 창을 닫으면 멈춰요', 17, COLOR.muted).setOrigin(0.5));
    // 창을 먼저 그린 뒤 셈을 시작 (기록을 처음부터 다시 돌리느라 잠깐 바쁨)
    const wait = scene.time.delayedCall(60, () => {
      stop = runReview(
        r,
        seat,
        (p) => {
          bar.width = Math.max(3, inner * p);
          label.setText(`${r.players[seat].name}의 수를 살피는 중… ${Math.floor(p * 100)}%`);
        },
        (done) => result(seat, done),
      );
    });
    stop = () => wait.remove();
  };

  const result = (seat: number, got: ReviewResult): void => {
    const list = got.findings;
    if (!list.length) {
      const y = frame(seat, 96);
      body.add(text(scene, W / 2, y + 24, got.spots ? '눈에 띄게 아쉬운 수가 없었어요!' : '둘 이상 중에 고른 장면이 없는 판이에요', 24, got.spots ? '#9be37a' : COLOR.ink, { fontStyle: '900' }).setOrigin(0.5));
      if (got.spots) body.add(text(scene, W / 2, y + 66, `고른 장면 ${got.spots}곳을 모두 살폈어요`, 18, COLOR.muted).setOrigin(0.5));
      return;
    }
    const y = frame(seat, list.length * (CARD + 10) + 50);
    list.forEach((f, i) => card(seat, f, y + i * (CARD + 10)));
    body.add(fitText(text(scene, W / 2, y + list.length * (CARD + 10) + 20, `고른 장면 ${got.spots}곳 중에서 · 나머지는 봇이 둔다고 보고 200판씩 돌린 확률이에요`, 17, COLOR.muted).setOrigin(0.5), inner));
  };

  const card = (seat: number, f: ReviewFinding, y: number): void => {
    const s = replayStateAt(r, f.at);
    const acts = legalActions(s);
    const miss = f.kind === 'miss';
    body.add(scene.add.rectangle(LEFT, y, inner, CARD, 0x000000, 0.3).setOrigin(0).setStrokeStyle(1, COLOR.line));
    body.add(scene.add.rectangle(LEFT, y, 8, CARD, miss ? 0xb23a48 : 0x5cc07a).setOrigin(0));
    body.add(fitText(text(scene, LEFT + 22, y + 28, `${f.turn}턴 · ${playerDistance(s, seat)}칸 남았을 때${miss ? '' : ' · 봇보다 잘 둔 수!'}`, 20, miss ? COLOR.gold : '#9be37a', { fontStyle: '900' }).setOrigin(0, 0.5), inner - (o.onTry ? 210 : 40)));
    if (o.onTry) body.add(button(scene, LEFT + inner - 172, y + 6, '여기부터 두기', () => o.onTry?.(f.at, seat), { w: 164, h: 48, size: 18, align: 'center', color: 0x2f7d5a }));
    const top = Math.max(f.mineRate, f.otherRate, 1);
    const row = (ry: number, head: string, i: number, rate: number, good: boolean) => {
      body.add(fitText(text(scene, LEFT + 22, ry, `${head} · ${choiceText(s, acts[i])}`, 18, COLOR.ink, { fontStyle: good ? 'bold' : 'normal' }).setOrigin(0, 0.5), inner - 120));
      body.add(scene.add.rectangle(LEFT + 22, ry + 16, Math.max(3, ((inner - 120) * rate) / top), 9, good ? 0x5cc07a : 0x8a6a4a).setOrigin(0));
      body.add(text(scene, LEFT + inner - 14, ry + 6, `${rate}%`, 25, good ? '#9be37a' : COLOR.ink, { fontStyle: '900' }).setOrigin(1, 0.5));
    };
    row(y + 74, '둔 수', f.mine, f.mineRate, !miss);
    row(y + 124, miss ? '더 좋은 수' : '봇이라면', f.other, f.otherRate, miss);
  };

  if (o.seat === null) {
    const y = frame(null, 60);
    body.add(text(scene, W / 2, y + 24, '누구의 수를 되짚을까요?', 22, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
  } else show(o.seat);
  return c;
}
