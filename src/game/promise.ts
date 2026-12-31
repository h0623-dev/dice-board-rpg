import type { Scene } from 'phaser';
import { onBack } from './backKey';
import { leather } from './chrome';
import { PROMISES } from './terms';
import { COLOR, button, text } from './theme';

const KEY = 'dbr-promise';
/** 약속 내용이 크게 바뀌면 올림 (다시 물어봄) */
const VERSION = '1';

function promised(): boolean {
  try {
    return localStorage.getItem(KEY) === VERSION;
  } catch {
    return true; // 저장이 막힌 브라우저에서는 들어올 때마다 묻지 않음
  }
}

/**
 * 온라인에 처음 들어올 때 한 번 [제안 2026-12-31]: 함께 놀 때의 약속.
 * 약속해야 대기실·방을 쓸 수 있음.
 * 글 쓰는 칸이 약속 창 위로 눌리지 않게, 장면은 이 창만 그리고 약속하면 장면을 다시 시작함. 반환: 물어보는 중인지
 */
export function askPromise(scene: Scene, leave: () => void): boolean {
  if (promised()) return false;
  const { width: W, height: H } = scene.scale;
  const h = 700;
  const y0 = (H - h) / 2;
  onBack(scene, leave);
  leather(scene, 0, 0, W, H);
  const c = scene.add.container(0, 0).setDepth(1200);
  c.add([
    scene.add.rectangle(0, 0, W, H, 0x000000, 0.45).setOrigin(0).setInteractive(),
    scene.add.rectangle(36, y0, W - 72, h, 0x24170e).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive(),
    text(scene, W / 2, y0 + 62, '함께 노는 약속', 40, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5),
    text(scene, W / 2, y0 + 112, '온라인에서는 이것만 지켜 주세요', 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5),
  ]);
  const g = scene.add.graphics();
  c.add(g);
  PROMISES.forEach((p, i) => {
    const y = y0 + 176 + i * 66;
    g.fillStyle(0xffb44a, 0.28).fillCircle(82, y, 16).fillStyle(0xffd98a, 1).fillCircle(82, y, 8);
    c.add(text(scene, 114, y, p, 22, '#ffffff', { fontStyle: 'bold', wordWrap: { width: W - 180, useAdvancedWrap: true } }).setOrigin(0, 0.5));
  });
  c.add(text(scene, W / 2, y0 + 446, '어긴 사람은 「말 가리기」 창에서 신고할 수 있어요', 19, COLOR.muted).setOrigin(0.5));
  c.add(button(scene, 70, y0 + 482, '약속하고 들어가기', () => {
    try {
      localStorage.setItem(KEY, VERSION);
    } catch {
      /* 막힌 브라우저 */
    }
    // 저장이 막힌 브라우저는 처음부터 묻지 않으므로 다시 시작해도 되묻지 않음
    scene.scene.restart();
  }, { w: W - 140, h: 92, size: 32, align: 'center' }));
  c.add(button(scene, 70, y0 + 592, '나가기', leave, { w: (W - 152) / 2, h: 66, size: 22, align: 'center', color: COLOR.subtle }));
  c.add(button(scene, 82 + (W - 152) / 2, y0 + 592, '자세히 읽기', () => scene.scene.start('privacy', { back: scene.scene.key, doc: 'terms' }), { w: (W - 152) / 2, h: 66, size: 22, align: 'center', color: COLOR.subtle }));
  return true;
}
