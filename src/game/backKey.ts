import type { Game, Scene } from 'phaser';
import { GameObjects } from 'phaser';
import { inAndroidApp } from './device';
import { ALWAYS_ON } from './lens';
import { FONT } from './theme';

/**
 * 휴대폰 「뒤로」 단추 [제안 2026-12-17]
 * 1) 화면을 덮은 창(반투명 덮개를 누르면 닫히는 창)이 있으면 그 창을 닫음
 * 2) 없으면 화면마다 정한 「뒤로」(보통 ◀ 단추와 같은 일)
 * 3) 처음 화면에서는 「한 번 더 누르면 나가요」 뒤에 두 번째로 누르면 나감
 * 안드로이드 앱은 MainActivity가 window.dbrBack()을 불러 묻고, 브라우저는 방문 기록 한 칸을 끼워 두고 popstate로 받음.
 * 컴퓨터에서는 Esc 키도 같음.
 */
const handlers = new WeakMap<Scene, () => void>();

/** 이 화면의 「뒤로」 동작을 정함 (화면이 다시 시작되면 새로 정함) */
export function onBack(scene: Scene, fn: () => void): void {
  handlers.set(scene, fn);
}

const EXIT_WINDOW = 2200;

/** 화면 전체를 덮은 반투명 덮개 중 맨 위의 것 (누르면 창이 닫히는 것만. 전투 무대의 막처럼 onPress로 다른 일을 하는 것은 뺌) */
function topShade(scene: Scene): GameObjects.Rectangle | null {
  const W = scene.scale.width;
  const H = scene.scale.height;
  let best: GameObjects.Rectangle | null = null;
  const walk = (list: GameObjects.GameObject[], visible: boolean): void => {
    const sorted = [...list].sort((a, b) => ((a as unknown as { depth: number }).depth ?? 0) - ((b as unknown as { depth: number }).depth ?? 0));
    for (const o of sorted) {
      const vis = visible && (o as unknown as { visible?: boolean }).visible !== false;
      if (!vis || !o.active) continue;
      if (o instanceof GameObjects.Container) walk(o.list, vis);
      else if (o instanceof GameObjects.Rectangle && o.input?.enabled && o.isFilled && o.fillAlpha > 0.2 && o.fillAlpha < 0.96) {
        const b = o.getBounds();
        if (b.width >= W * 0.95 && b.height >= H * 0.9 && o.listenerCount('pointerdown') > 0 && !o.getData('press')) best = o;
      }
    }
  };
  walk(scene.children.list, true);
  return best;
}

export function installBackKey(game: Game): void {
  let armedExit = 0;

  const toast = (scene: Scene): void => {
    const W = scene.scale.width;
    const H = scene.scale.height;
    const t = scene.add.text(W / 2, H - 140, '한 번 더 누르면 나가요', { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: '#f5e6c8', backgroundColor: '#000000cc', padding: { x: 20, y: 12 }, resolution: 2 });
    t.setOrigin(0.5).setDepth(5000);
    scene.time.delayedCall(EXIT_WINDOW - 200, () => t.destroy());
  };

  /** true: 게임 안에서 처리함. false: 나가도 됨 */
  const back = (): boolean => {
    // 늘 켜져 있는 장면(가로 화면 안내·돋보기)은 빼고 (처음 자리의 장면에 알림을 띄움)
    const scenes = (game.scene.getScenes(true, true) as Scene[]).filter((s) => !ALWAYS_ON.has(s.scene.key));
    for (const s of scenes) {
      const shade = topShade(s);
      if (shade) {
        shade.emit('pointerdown');
        return true;
      }
    }
    for (const s of scenes) {
      const fn = handlers.get(s);
      if (fn) {
        fn();
        return true;
      }
    }
    // 처음 화면(또는 정한 동작이 없는 화면): 두 번 눌러 나가기
    const now = Date.now();
    if (now - armedExit < EXIT_WINDOW) return false;
    armedExit = now;
    if (scenes[0]) toast(scenes[0]);
    return true;
  };

  (window as unknown as { dbrBack?: () => boolean }).dbrBack = back;

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') back();
  });

  // 앱은 MainActivity가 dbrBack을 직접 부름 → 브라우저 방문 기록은 건드리지 않음
  if (inAndroidApp()) return;

  // 브라우저: 기록 한 칸을 끼워 두고, 뒤로 가면 그 칸이 빠지면서 popstate가 옴.
  // 크롬은 사용자가 누르지 않고 끼운 칸을 뒤로 가기에서 건너뛰므로, 화면을 누를 때 끼움
  let guard = false;
  const arm = (): void => {
    if (guard) return;
    guard = true;
    history.pushState({ dbr: 1 }, '');
  };
  window.addEventListener('pointerdown', arm, true);
  window.addEventListener('keydown', arm, true);
  window.addEventListener('popstate', () => {
    if (!guard) return;
    guard = false;
    if (back()) arm();
    else history.back();
  });
}
