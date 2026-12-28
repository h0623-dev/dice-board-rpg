import type { GameObjects, Scene } from 'phaser';
import type { ReplayRecord } from '../rules';
import { LESSON_INTRO, LESSON_STEPS } from './lessonSteps';
import { loadSave, storeLessonDone } from './save';
import { COLOR, button, text } from './theme';

/** 배우기 [제안 2026-12-28]: 앞부분을 정해 둔 두 명 연습 판. 정해 둔 데까지 하나씩 눌러 보고, 그 뒤는 마음대로 */
export async function startLesson(scene: Scene): Promise<void> {
  const record = (await import('./lesson.json')).default as unknown as ReplayRecord;
  if (!scene.scene.isActive()) return;
  const me = loadSave().name;
  const players = record.players.map((p, i) => (i === 0 && me ? { ...p, name: me } : p));
  scene.scene.start('field', { humans: [0], practice: { record: { ...record, players }, at: 0, lesson: true } });
}

/** 가운데 창: 제목, 글 몇 줄, 단추 하나 또는 둘. 바깥을 눌러도 닫히지 않음 */
function panel(scene: Scene, title: string, lines: readonly string[], buttons: [string, () => void][]): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const w = W - 64;
  const body = lines.map((l) => text(scene, 0, 0, l, 22, COLOR.ink, { wordWrap: { width: w - 72, useAdvancedWrap: true }, lineSpacing: 8 }));
  const h = 212 + body.reduce((n, t) => n + t.height + 16, 0);
  const [x, top] = [(W - w) / 2, (H - h) / 2];
  const c = scene.add.container(0, 0, [
    scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive(),
    scene.add.rectangle(W / 2, H / 2, w, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive(),
    text(scene, W / 2, top + 50, title, 34, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5),
    // 그만두기 창(980)보다 뒤에: 「뒤로」를 누르면 그 창이 앞에 보이게
  ]).setDepth(970);
  let y = top + 96;
  for (const t of body) {
    c.add(t.setPosition(x + 36, y));
    y += t.height + 16;
  }
  const bw = buttons.length > 1 ? (w - 72 - 12) / 2 : 320;
  buttons.forEach(([label, run], i) =>
    c.add(button(scene, buttons.length > 1 ? x + 36 + i * (bw + 12) : (W - bw) / 2, top + h - 92, label, () => (c.destroy(), run()), { w: bw, h: 64, size: 24, align: 'center', color: i ? COLOR.subtle : undefined })),
  );
  return c;
}

export function lessonIntro(scene: Scene, start: () => void): void {
  panel(scene, '배우기', LESSON_INTRO, [['시작하기', start]]);
}

/** 정해 둔 데까지 마침. 이때 배운 것으로 적음 */
export function lessonOutro(scene: Scene, left: number, onStay: () => void, onLeave: () => void): void {
  storeLessonDone();
  panel(scene, '다 배웠어요!', [`이제 마음대로 둬 보세요. 탑까지 ${left}칸 남았고, 먼저 도착하면 이겨요.`, '모르는 칸이나 카드는 눌러 보면 설명이 나와요.'], [
    ['이어서 두기', onStay],
    ['그만하기', onLeave],
  ]);
}

/** 단계 설명 상자: 판 위쪽에, 할 일을 할 때까지 남아 있음 */
export function lessonBox(scene: Scene, x: number, y: number, w: number, index: number, confirming: boolean): GameObjects.Container {
  const step = LESSON_STEPS[index];
  const body = text(scene, 20, 50, (confirming && step.confirm) || step.body, 20, COLOR.ink, { wordWrap: { width: w - 40, useAdvancedWrap: true }, lineSpacing: 6 });
  const bg = scene.add.rectangle(0, 0, w, body.height + 68, 0x1c120a, 0.96).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive();
  return scene.add
    .container(x, y, [bg, text(scene, 20, 14, step.title, 22, COLOR.gold, { fontStyle: '900' }), text(scene, w - 20, 16, `배우기 ${index + 1}/${LESSON_STEPS.length}`, 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0), body])
    .setDepth(650);
}
