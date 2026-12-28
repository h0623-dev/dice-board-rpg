import type { GameObjects, Scene } from 'phaser';
import { reachPercent, type Fate } from '../rules';
import { fitText, text } from './theme';

/** 싸움 미리 셈 막대에 넣을 것: 상대가 겪는 일과 내가 겪는 일 (넷을 더하면 1) */
export interface OddsBar {
  foe: Fate;
  me: Fate;
  /** 상대가 수문장이면 물러나지 않고 쓰러짐 */
  foeKeeper: boolean;
}

/** 막대가 들어간 단추 높이 */
export const ODDS_H = 92;

const FOE = { start: 0x1f8f4e, back: 0x8fdc9c };
const ME = { start: 0xb8261d, back: 0xf6b64e };

/** 막대 아래 글. short면 출발점(가장 큰 일)만 */
export function oddsText(o: OddsBar, short: boolean): { foe: string; me: string } {
  const back = (f: Fate) => (f.back > 0 ? `평균 ${Math.max(1, Math.round(f.steps))}칸 뒤로 ${reachPercent(f.back)}` : '');
  const join = (who: string, ...parts: string[]) => `${who} ${parts.filter(Boolean).join(' · ')}`;
  if (o.foeKeeper) {
    const foe = `쓰러뜨림 ${reachPercent(o.foe.start + o.foe.back)}`;
    return { foe, me: short ? `나 출발점 ${reachPercent(o.me.start)}` : join('나', back(o.me), `출발점 ${reachPercent(o.me.start)}`) };
  }
  if (short) return { foe: `상대 출발점 ${reachPercent(o.foe.start)}`, me: `나 출발점 ${reachPercent(o.me.start)}` };
  return { foe: join('상대', `출발점 ${reachPercent(o.foe.start)}`, back(o.foe)), me: join('나', back(o.me), `출발점 ${reachPercent(o.me.start)}`) };
}

/**
 * 왼쪽부터 상대 출발점 · 상대 뒤로 | 나 뒤로 · 나 출발점. 색만으로 구별하지 않게
 * 이기고 지는 사이에 굵은 흰 금을 긋고 아래에 글로도 적음
 */
export function drawOdds(scene: Scene, o: OddsBar, x: number, y: number, w: number): GameObjects.GameObject[] {
  const h = 18;
  const g = scene.add.graphics();
  g.fillStyle(0x1a1009, 1).fillRect(x - 2, y - 2, w + 4, h + 4);
  let at = x;
  const part = (chance: number, color: number) => {
    const pw = chance * w;
    if (pw > 0) g.fillStyle(color, 1).fillRect(at, y, pw, h);
    at += pw;
  };
  part(o.foe.start, FOE.start);
  part(o.foe.back, FOE.back);
  const mid = at;
  part(o.me.back, ME.back);
  part(o.me.start, ME.start);
  g.fillStyle(0xffffff, 0.22).fillRect(x, y, w, 5);
  g.fillStyle(0x1a1009, 1).fillRect(mid - 4, y - 4, 8, h + 8);
  g.fillStyle(0xffffff, 1).fillRect(mid - 2, y - 3, 4, h + 6);
  const label = oddsText(o, w < 500);
  const style = { fontStyle: '700', stroke: '#1a1009', strokeThickness: 3 };
  const ty = y + h + 15;
  return [
    g,
    fitText(text(scene, x, ty, label.foe, 17, '#eaffef', style).setOrigin(0, 0.5), w * 0.56, 14),
    fitText(text(scene, x + w, ty, label.me, 17, '#fff0dc', style).setOrigin(1, 0.5), w * 0.5, 14),
  ];
}
