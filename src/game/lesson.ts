import type { GameObjects, Scene } from 'phaser';
import type { ReplayRecord } from '../rules';
import { LESSON_INTRO, LESSON_STEPS } from './lessonSteps';
import { loadSave, storeLessonDone } from './save';
import { COLOR, button, text } from './theme';
import { assetId } from './assets';
import { calm } from './calm';
import { portraitCut } from './fieldPanels';
import { panel, panelAt } from './panel';
import { sharpest } from './sharpArt';

/** 가르쳐 주는 사람: 규칙 퀴즈도 내는 기억 서기관 카시우스 */
const GUIDE = 'cassius';

/** 배우기 [제안 2026-12-28]: 앞부분을 정해 둔 두 명 연습 판. 정해 둔 데까지 하나씩 눌러 보고, 그 뒤는 마음대로 */
export async function startLesson(scene: Scene): Promise<void> {
  const record = (await import('./lesson.json')).default as unknown as ReplayRecord;
  if (!scene.scene.isActive()) return;
  const me = loadSave().name;
  const players = record.players.map((p, i) => (i === 0 && me ? { ...p, name: me } : p));
  scene.scene.start('field', { humans: [0], practice: { record: { ...record, players }, at: 0, lesson: true } });
}

/** 가운데 창: 제목, 글 몇 줄, 단추 하나 또는 둘. 바깥을 눌러도 닫히지 않음 */
function notice(scene: Scene, title: string, lines: readonly string[], buttons: [string, () => void][]): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const w = W - 64;
  const body = lines.map((l) => text(scene, 0, 0, l, 22, COLOR.ink, { wordWrap: { width: w - 72, useAdvancedWrap: true }, lineSpacing: 8 }));
  const h = 212 + body.reduce((n, t) => n + t.height + 16, 0);
  const [x, top] = [(W - w) / 2, (H - h) / 2 + 110];
  // 카시우스가 창 뒤에서 올라와 말해 줌
  const key = sharpest(scene, assetId.piece(GUIDE));
  const host = scene.textures.exists(key) ? scene.add.image(W / 2, top + 60, key).setOrigin(0.5, 1) : null;
  host?.setScale(430 / host.height);
  if (host && !calm()) scene.tweens.add({ targets: host.setY(top + 200), y: top + 60, duration: 380, delay: 80, ease: 'Back.easeOut' });
  const c = scene.add.container(0, 0, [
    scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive(),
    ...(host ? [host] : []),
    panel(scene, W / 2, top + h / 2, w, h),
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
  notice(scene, '배우기', LESSON_INTRO, [['시작하기', start]]);
}

/** 정해 둔 데까지 마침. 이때 배운 것으로 적음 */
export function lessonOutro(scene: Scene, left: number, onStay: () => void, onLeave: () => void): void {
  storeLessonDone();
  notice(scene, '다 배웠어요!', [`이제 마음대로 둬 보세요. 탑까지 ${left}칸 남았고, 먼저 도착하면 이겨요.`, '모르는 칸이나 카드는 눌러 보면 설명이 나와요.'], [
    ['이어서 두기', onStay],
    ['그만하기', onLeave],
  ]);
}

/** 말하는 얼굴 칸의 크기, 그 오른쪽 글 자리 */
const [FW, FH, LEFT] = [96, 116, 134];

const guideFace = (scene: Scene): GameObjects.Container => scene.add.container(20 + FW / 2, 18 + FH / 2, portraitCut(scene, GUIDE, -FW / 2, -FH / 2, FW, FH, COLOR.goldN));

const nod = (scene: Scene, face: GameObjects.Container): void => void scene.tweens.add({ targets: face, y: face.y - 12, angle: -5, duration: 130, delay: 180, yoyo: true, ease: 'Quad.easeOut' });

/** 처음 하는 사람 도움말 [제안]: 그 상황을 처음 만났을 때 한 번. 굴리기 단추(판 오른쪽 아래)를 가리지 않게 판 위쪽에 */
export function tipBox(scene: Scene, x: number, y: number, w: number, body: string, close: () => void): GameObjects.Container {
  const lines = text(scene, LEFT, 18, body, 20, COLOR.ink, { wordWrap: { width: w - LEFT - 18, useAdvancedWrap: true }, lineSpacing: 6 });
  const h = Math.max(lines.height + 98, FH + 36);
  const face = guideFace(scene);
  const box = scene.add
    .container(x, y, [
      panelAt(scene, 0, 0, w, h, { still: true }),
      face,
      lines,
      text(scene, LEFT, h - 42, '메뉴에서 다시 켤 수 있어요', 17, COLOR.muted).setOrigin(0, 0.5),
      button(scene, w - 164, h - 70, '알겠어요', close, { w: 146, h: 54, size: 19, align: 'center' }),
    ])
    .setDepth(650);
  if (!calm()) {
    scene.tweens.add({ targets: box.setAlpha(0), alpha: 1, duration: 180 });
    nod(scene, face);
  }
  return box;
}

/** 단계 설명 상자: 카시우스가 옆에서 말해 줌. 판 위쪽에, 할 일을 할 때까지 남아 있음 */
export function lessonBox(scene: Scene, x: number, y: number, w: number, index: number, confirming: boolean): GameObjects.Container {
  const step = LESSON_STEPS[index];
  const body = text(scene, LEFT, 50, (confirming && step.confirm) || step.body, 20, COLOR.ink, { wordWrap: { width: w - LEFT - 18, useAdvancedWrap: true }, lineSpacing: 6 });
  const h = Math.max(body.height + 68, FH + 36);
  const face = guideFace(scene);
  const box = scene.add
    .container(x, y, [panelAt(scene, 0, 0, w, h, { still: true }), face, text(scene, LEFT, 14, step.title, 23, COLOR.gold, { fontStyle: '900' }), text(scene, w - 20, 16, `배우기 ${index + 1}/${LESSON_STEPS.length}`, 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0), body])
    .setDepth(650);
  // 새 말을 할 때만 한 번 튀어 오름 (판이 다시 그려질 때마다가 아니라)
  const now = `${index}${confirming}`;
  if (scene.data.get('lessonSaid') !== now && !calm()) {
    scene.data.set('lessonSaid', now);
    // 자리는 바로 잡음: 전투 무대가 이 상자 아래 끝에 맞춰 섬
    scene.tweens.add({ targets: box.setAlpha(0), alpha: 1, duration: 180 });
    nod(scene, face);
  }
  return box;
}
