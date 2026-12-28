import { GameObjects, Scene } from 'phaser';
import { legalActions, puzzleResult, puzzleRight, puzzleScore, replayStateAt, type Action, type GameState, type Puzzle } from '../rules';
import { loadPuzzles, loadSave } from './save';
import { COLOR, button, fitText, text } from './theme';

/** 문제 하나 + 손으로 쓴 풀이 */
export interface PuzzleItem extends Puzzle {
  note: string;
}

let cache: PuzzleItem[] | null = null;

/** 문제 묶음은 풀 때만 받음 (첫 화면을 무겁게 하지 않게) */
export async function loadPuzzleItems(): Promise<PuzzleItem[]> {
  cache ??= (await import('./puzzles.json')).default as unknown as PuzzleItem[];
  return cache;
}

/** 문제 한 판 열기. 고르는 자리는 내 이름으로 */
export function startPuzzle(scene: Scene, list: readonly PuzzleItem[], index: number): void {
  const p = list[index];
  const me = loadSave().name;
  const players = p.record.players.map((x, i) => (i === p.seat && me ? { ...x, name: me } : x));
  scene.scene.start('field', { humans: [p.seat], practice: { record: { ...p.record, players }, at: p.at, puzzle: { index, total: list.length } } });
}

const LEFT = 40;

/** 문제 목록 창 [제안 2026-12-28]: 번호를 눌러 풂. 처음에 맞혔으면 초록, 틀렸으면 붉은색 */
export function puzzleListPanel(scene: Scene, list: readonly PuzzleItem[], onClose: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  const save = loadPuzzles();
  const cols = 4;
  const cw = Math.floor((inner - 10 * (cols - 1)) / cols);
  const rows = Math.ceil(list.length / cols);
  const h = 292 + rows * 82;
  const top = Math.max(16, (H - h) / 2);
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, top + h / 2, W - 32, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(290);
  const close = () => {
    c.destroy();
    onClose();
  };
  shade.on('pointerdown', close);
  c.add(text(scene, LEFT, top + 38, '한 수 문제', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  c.add(text(scene, LEFT, top + 76, '실제 판의 한 장면이에요. 1위를 하려면 어떤 수가 가장 좋을까요? 고르면 수마다 1위 확률을 알려 줘요.', 18, COLOR.ink, { wordWrap: { width: inner, useAdvancedWrap: true }, lineSpacing: 6 }));
  const score = puzzleScore(save, list);
  c.add(text(scene, LEFT, top + 164, score.tried ? `${score.total}문제 중 ${score.tried}개 풂 · ${score.right}개 맞힘` : `모두 ${score.total}문제`, 20, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5));
  list.forEach((p, i) => {
    const got = puzzleResult(save, p);
    const x = LEFT + (i % cols) * (cw + 10);
    const y = top + 192 + Math.floor(i / cols) * 82;
    c.add(button(scene, x, y, `${i + 1}번${got === null ? '' : got ? ' ✔' : ' ✘'}`, () => startPuzzle(scene, list, i), { w: cw, h: 70, size: 22, align: 'center', color: got === null ? COLOR.subtle : got ? 0x2f7d5a : 0x8a3a2a }));
  });
  const next = list.findIndex((p) => puzzleResult(save, p) === null);
  c.add(button(scene, LEFT, top + h - 82, next < 0 ? '처음부터 다시 보기' : `${next + 1}번 문제 풀기 ▶`, () => startPuzzle(scene, list, Math.max(0, next)), { w: inner, h: 62, size: 22, align: 'center' }));
  return c;
}

/** 고른 뒤의 답 창: 수마다 1위 확률, 풀이 */
export function puzzleAnswerPanel(
  scene: Scene,
  item: PuzzleItem,
  state: GameState,
  picked: Action,
  o: { index: number; total: number; label: (a: Action) => string; onGoOn: () => void; onAgain: () => void; onNext: () => void; onList: () => void },
): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  const acts = legalActions(state);
  const mine = pickIndex(state, picked);
  const right = puzzleRight(item.rates, mine);
  const order = acts.map((_, i) => i).sort((a, b) => item.rates[b] - item.rates[a]);
  const note = text(scene, LEFT, 0, item.note, 19, COLOR.ink, { wordWrap: { width: inner, useAdvancedWrap: true }, lineSpacing: 7 });
  const rowH = 78;
  const h = 116 + acts.length * rowH + note.height + 204;
  const top = Math.max(16, (H - h) / 2);
  const c = scene.add.container(0, 0, [scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive(), scene.add.rectangle(W / 2, top + h / 2, W - 32, h, 0x24170e).setStrokeStyle(3, COLOR.goldN)]).setDepth(985);
  c.add(text(scene, W / 2, top + 40, right ? '가장 좋은 수예요!' : '더 좋은 수가 있어요', 30, right ? '#9be37a' : '#ff9a8a', { fontStyle: '900' }).setOrigin(0.5));
  c.add(text(scene, W / 2, top + 80, `문제 ${o.index + 1}/${o.total} · 수마다 1위를 할 확률`, 18, COLOR.muted).setOrigin(0.5));
  const best = Math.max(...item.rates);
  order.forEach((i, k) => {
    const y = top + 108 + k * rowH;
    const good = puzzleRight(item.rates, i);
    c.add(scene.add.rectangle(LEFT, y, inner, rowH - 8, 0x000000, 0.3).setOrigin(0).setStrokeStyle(i === mine ? 3 : 1, i === mine ? COLOR.goldN : COLOR.line));
    c.add(scene.add.rectangle(LEFT + 14, y + 46, Math.max(3, ((inner - 130) * item.rates[i]) / Math.max(1, best)), 14, good ? 0x5cc07a : 0x8a6a4a).setOrigin(0));
    c.add(fitText(text(scene, LEFT + 14, y + 22, `${i === mine ? '내가 고른 수 · ' : ''}${o.label(acts[i])}`, 19, i === mine ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner - 130));
    c.add(text(scene, LEFT + inner - 14, y + 35, `${Math.round(item.rates[i])}%`, 28, good ? '#9be37a' : COLOR.ink, { fontStyle: '900' }).setOrigin(1, 0.5));
  });
  let y = top + 116 + acts.length * rowH;
  c.add(note.setY(y));
  y += note.height + 26;
  c.add(fitText(text(scene, LEFT, y, `수마다 봇끼리 끝까지 ${item.games}판씩 돌린 결과예요. 상대 손패는 모르는 것으로 셈했어요`, 17, COLOR.muted).setOrigin(0, 0.5), inner));
  const half = Math.floor((inner - 10) / 2);
  c.add(button(scene, LEFT, y + 26, '이 수로 이어서 두기', o.onGoOn, { w: half, h: 62, size: 20, align: 'center', color: 0x2f7d5a }));
  c.add(button(scene, LEFT + half + 10, y + 26, o.index + 1 < o.total ? '다음 문제 ▶' : '문제 목록으로', o.index + 1 < o.total ? o.onNext : o.onList, { w: half, h: 62, size: 20, align: 'center' }));
  c.add(button(scene, LEFT, y + 98, '다시 고르기', o.onAgain, { w: half, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
  c.add(button(scene, LEFT + half + 10, y + 98, '문제 목록', o.onList, { w: half, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
  return c;
}

/** 고른 수가 legalActions의 몇 번째인가 */
export function pickIndex(s: GameState, a: Action): number {
  const key = JSON.stringify(a);
  return legalActions(s).findIndex((x) => JSON.stringify(x) === key);
}

/** 문제 장면의 상태 */
export const puzzleState = (p: Puzzle): GameState => replayStateAt(p.record, p.at);
