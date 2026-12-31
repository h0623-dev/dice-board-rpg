import { GameObjects, Scene } from 'phaser';
import { legalActions, mapById, puzzleResult, puzzleRight, puzzleScore, replayStateAt, type Action, type GameState, type Puzzle } from '../rules';
import { loadPuzzles, loadSave } from './save';
import { COLOR, button, fitText, onPress, text } from './theme';
import { portraitCut } from './fieldPanels';
import { mapThumb } from './mapPreview';
import { panel } from './panel';
import { openWindow } from './window';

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

/** 문제 목록 창 [제안 2026-12-28, 그림 칸 2026-12-31]: 문제마다 그 판의 맵과 내가 맡은 사람. 처음에 맞혔으면 초록, 틀렸으면 붉은색 */
export function puzzleListPanel(scene: Scene, list: readonly PuzzleItem[], onClose: () => void): GameObjects.Container {
  const save = loadPuzzles();
  const score = puzzleScore(save, list);
  const next = list.findIndex((p) => puzzleResult(save, p) === null);
  return openWindow(scene, {
    title: '한 수 문제',
    note: score.tried ? `${score.total}문제 중 ${score.tried}개 풂 · ${score.right}개 맞힘` : '실제 판의 한 장면. 어떤 수가 가장 좋을까요?',
    depth: 290,
    build: (put, w) => {
      const cols = 4;
      const gap = 12;
      const cw = Math.floor((w - gap * (cols - 1)) / cols);
      const [mapH, ch] = [96, 150];
      list.forEach((p, i) => {
        const got = puzzleResult(save, p);
        const x = (i % cols) * (cw + gap) + 3;
        const y = Math.floor(i / cols) * (ch + 14) + 5;
        const w0 = cw - 6;
        const edge = i === next ? COLOR.goldN : got === null ? COLOR.brass : got ? 0x5cc07a : 0xd05a4a;
        const back = scene.add.rectangle(x - 3, y - 3, w0 + 6, ch, edge).setOrigin(0);
        put(back);
        put(mapThumb(scene, mapById(p.record.mapId), x, y, w0, mapH, edge));
        put(scene.add.rectangle(x, y + mapH, w0, ch - mapH - 6, got === null ? 0x2a1a10 : got ? 0x1f5a3e : 0x6a2a1e).setOrigin(0));
        const hero = p.record.players[p.seat].units[0].members[0].chessman;
        put(portraitCut(scene, hero, x + w0 - 62, y + mapH - 34, 56, 72, edge));
        put(scene.add.circle(x + 22, y + 22, 19, 0x1a0e08, 0.9).setStrokeStyle(2, edge));
        put(text(scene, x + 22, y + 22, `${i + 1}`, 20, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
        put(fitText(text(scene, x + 8, y + mapH + 24, got === null ? (i === next ? '이 문제' : '새 문제') : got ? '맞힘 ○' : '틀림 ×', 18, got === null ? COLOR.ink : '#ffffff', { fontStyle: '800' }).setOrigin(0, 0.5), w0 - 78, 14));
        onPress(back.setInteractive({ useHandCursor: true }), () => startPuzzle(scene, list, i));
      });
      return Math.ceil(list.length / cols) * (ch + 14) + 4;
    },
    foot: [{ label: next < 0 ? '처음부터 다시 보기' : `${next + 1}번 문제 풀기 ▶`, run: () => startPuzzle(scene, list, Math.max(0, next)) }],
    onClose,
  }).root;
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
  const c = scene.add.container(0, 0, [scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive(), panel(scene, W / 2, top + h / 2, W - 32, h)]).setDepth(985);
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
