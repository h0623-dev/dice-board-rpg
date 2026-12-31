import type { GameObjects, Scene } from 'phaser';
import { calm } from './calm';
import { COLOR, mix } from './theme';

// 창 틀 [제안 2026-12-31]: 화면 위에 뜨는 모든 창이 같은 모양과 같은 움직임.
//  - 가죽 결 바탕, 둥근 금테 두 줄, 네 귀의 놋쇠 장식, 위쪽에 고인 등불 빛, 아래로 떨어지는 그림자
//  - 열릴 때 살짝 떠오름 (움직임 줄이기면 바로). 안의 것을 고쳐 다시 그릴 때는 움직이지 않음

const LEATHER = 'ui-leather';
const R = 22;
/** 이 시간 안에 다시 만들면 같은 창을 고쳐 그린 것으로 봄 */
const REDRAW = 60;
const lastSeen = new WeakMap<Scene, number>();

export interface PanelLook {
  /** 바깥 금테의 색 (플레이어 색 등) */
  rim?: number;
  /** 뒤가 조금 비치게 */
  alpha?: number;
  /** 열리는 움직임 없이 */
  still?: boolean;
}

/** 창 틀. x·y = 가운데. 뒤의 것이 눌리지 않게 막음 */
export function panel(scene: Scene, x: number, y: number, w: number, h: number, look: PanelLook = {}): GameObjects.Container {
  const rim = look.rim ?? COLOR.goldN;
  const [l, t] = [-w / 2, -h / 2];
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.4).fillRoundedRect(l - 2, t + 6, w + 4, h + 8, R + 4);
  g.fillStyle(COLOR.outline, 1).fillRoundedRect(l - 4, t - 4, w + 8, h + 8, R + 4);
  g.fillStyle(rim, 1).fillRoundedRect(l - 1, t - 1, w + 2, h + 2, R + 1);
  g.fillStyle(mix(rim, 0x000000, 0.55), 1).fillRoundedRect(l + 3, t + 3, w - 6, h - 6, R - 2);
  g.fillStyle(COLOR.panelDark, 1).fillRoundedRect(l + 5, t + 5, w - 10, h - 10, R - 4);
  const parts: GameObjects.GameObject[] = [g];
  if (scene.textures.exists(LEATHER)) parts.push(scene.add.tileSprite(l + 9, t + 9, w - 18, h - 18, LEATHER).setOrigin(0).setTileScale(0.5).setTint(0xb0a098));
  const over = scene.add.graphics();
  // 위에서 비추는 등불 빛과 아래쪽 그늘
  const lit = Math.min(150, h * 0.35);
  over.fillGradientStyle(0xffc070, 0xffc070, 0xffc070, 0xffc070, 0.13, 0.13, 0, 0).fillRect(l + 9, t + 9, w - 18, lit);
  over.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.38, 0.38).fillRect(l + 9, -t - 9 - lit, w - 18, lit);
  over.lineStyle(1.5, mix(rim, 0xffffff, 0.2), 0.35).strokeRoundedRect(l + 11, t + 11, w - 22, h - 22, R - 9);
  // 네 귀의 놋쇠 마름모
  for (const [cx, cy] of [[l + 13, t + 13], [-l - 13, t + 13], [l + 13, -t - 13], [-l - 13, -t - 13]]) {
    diamond(over, cx, cy, 9, COLOR.outline);
    diamond(over, cx, cy, 7, COLOR.brass);
    diamond(over, cx - 1, cy - 1.5, 3, 0xffe9b0);
  }
  parts.push(over, scene.add.rectangle(0, 0, w, h, 0x000000, 0).setInteractive());
  const c = scene.add.container(x, y, parts);
  if (look.alpha !== undefined) for (const p of [g, parts[1]]) (p as GameObjects.Graphics).setAlpha(look.alpha);
  const now = scene.time.now;
  const again = now - (lastSeen.get(scene) ?? -Infinity) < REDRAW;
  c.once('destroy', () => lastSeen.set(scene, scene.time?.now ?? 0));
  if (!look.still && !again && !calm()) scene.time.delayedCall(0, () => rise(scene, c));
  return c;
}

/** 왼쪽 위 자리로 놓는 창 틀 */
export const panelAt = (scene: Scene, x: number, y: number, w: number, h: number, look: PanelLook = {}): GameObjects.Container => panel(scene, x + w / 2, y + h / 2, w, h, look);

function diamond(g: GameObjects.Graphics, x: number, y: number, r: number, color: number): void {
  g.fillStyle(color, 1);
  g.fillPoints([{ x, y: y - r }, { x: x + r, y }, { x, y: y + r }, { x: x - r, y }] as never, true);
}

/** 창 전체가 (글과 단추까지) 떠오르며 나타남 */
function rise(scene: Scene, frame: GameObjects.Container): void {
  if (!frame.scene) return;
  let root = frame;
  while (root.parentContainer) root = root.parentContainer;
  if (root.getData('risen')) return;
  root.setData('risen', true);
  const y = root.y;
  const alpha = root.alpha;
  root.setY(y + 26).setAlpha(alpha * 0.2);
  scene.tweens.add({ targets: root, y, alpha, duration: 170, ease: 'Cubic.easeOut' });
}
