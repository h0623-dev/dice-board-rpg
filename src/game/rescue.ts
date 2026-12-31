import type { Game } from 'phaser';
import { ALWAYS_ON } from './lens';
import { isOurs, noteTrouble, troubleOf, type Trouble } from './trouble';

/** 이만큼 화면을 그릴 동안 게임이 한 번도 나아가지 않으면 멈춘 것 (절전 설정으로 적게 그려도 넉넉함) */
const PATIENCE = 24;
/** 혼자 다시 여는 것은 이 시간에 한 번만 (끝없이 다시 열리지 않게) */
const RELOAD_GAP = 60_000;
const RELOAD_KEY = 'rescue-reopened';

/** 게임을 나아가게 하는 고리의 안쪽 (Phaser가 형을 밝히지 않은 것) */
type Raf = { step: FrameRequestCallback; timeOutID: number };

/** 안내 화면도 못 띄울 때: 아예 다시 엶. 하던 판은 저장돼 있어 처음 화면에서 이어 함 */
function reopen(): void {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) ?? 0) < RELOAD_GAP) return;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return;
  }
  location.reload();
}

/**
 * 안전망 [제안 2026-12-31]: Phaser는 그리는 도중 오류가 나면 다음 그리기를 부르지 않아 화면이 그대로 얼어붙음.
 * 그때(그리고 판을 두는 중에 뜻밖의 오류가 났을 때) 모든 화면을 닫고 「다시 켜기」 안내를 띄움.
 */
export function installRescue(game: Game): void {
  let shown = false;
  const current = () => game.scene.getScenes(true).find((s) => !ALWAYS_ON.has(s.scene.key) && s.scene.key !== 'boot')?.scene.key ?? '시작';

  const show = (t: Trouble, stuck: boolean): void => {
    // 안내 화면에서 또 오류가 나면 다시 여는 수밖에 없음
    if (shown) return reopen();
    shown = true;
    try {
      for (const s of game.scene.getScenes(true)) if (!ALWAYS_ON.has(s.scene.key) && s.scene.key !== 'boot') game.scene.stop(s.scene.key);
      game.scene.start('rescue', t);
      if (stuck) {
        const raf = game.loop.raf as unknown as Raf;
        raf.timeOutID = requestAnimationFrame(raf.step);
      }
    } catch {
      reopen();
    }
  };

  /** 게임이 아직 나아가고 있는지 화면을 몇 번 그리는 동안 지켜봄 */
  const watch = (t: Trouble): void => {
    const from = game.loop.frame;
    let left = PATIENCE;
    const look = () => {
      if (game.loop.frame !== from) return;
      if (--left > 0) return void requestAnimationFrame(look);
      show(t, true);
    };
    requestAnimationFrame(look);
  };

  window.addEventListener('error', (e) => {
    if (!isOurs(e.error, location.origin)) return;
    const t = troubleOf(e.error, current(), new Date());
    noteTrouble(t);
    watch(t);
  });
  // 차례를 진행하던 중의 오류: 화면은 움직여도 판이 더 나아가지 않음
  window.addEventListener('unhandledrejection', (e) => {
    if (!isOurs(e.reason, location.origin)) return;
    const scene = current();
    const t = troubleOf(e.reason, scene, new Date());
    noteTrouble(t);
    if (scene === 'field') show(t, false);
  });
}
