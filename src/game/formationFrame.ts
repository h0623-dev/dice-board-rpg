import type { GameObjects, Scene } from 'phaser';
import { chessman, type FormationSlot, type UnitConfig } from '../rules';
import { COLOR, button, personalName, text } from './theme';

/** 편성 창들(주고받기·받은 편성·저장 칸)이 함께 쓰는 것 */
export const LEFT = 40;
/** 시험 창(300)보다 아래, 편성 화면(100)보다 위 */
const DEPTH = 290;
export const BAD = '#ff9a8a';
export const GOOD = '#9be37a';
export const count = (units: readonly UnitConfig[]): number => units.reduce((n, u) => n + u.members.length, 0);

/** 저장 칸에 보일 이름: 붙인 이름, 없으면 첫 팀 공격 자리 체스맨으로 지음 */
export function slotName(s: FormationSlot): string {
  return s.name || autoSlotName(s.units);
}

export function autoSlotName(units: readonly UnitConfig[]): string {
  const first = units[0]?.members;
  const lead = first?.find((m) => m.slot === 'attack') ?? first?.[0];
  return lead ? `${personalName(chessman(lead.chessman).name)} 편성` : '';
}

/** 덮개 + 가운데 상자 + 제목 + 닫기 */
export function frame(scene: Scene, h: number, title: string, onClose: () => void): { c: GameObjects.Container; top: number; close: () => void } {
  const { width: W, height: H } = scene.scale;
  const top = Math.max(16, (H - h) / 2);
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, top + h / 2, W - 32, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(DEPTH);
  const close = () => {
    c.destroy();
    onClose();
  };
  shade.on('pointerdown', close);
  c.add(text(scene, LEFT, top + 36, title, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  return { c, top, close };
}
