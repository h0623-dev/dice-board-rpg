// 돋보기 [제안 2026-12-29]: 화면 가장자리 손잡이를 누른 채 끌면 손가락 밑이 두 배로 보임. 놓일 자리와 설정만 (그리기는 LensScene).
import type { Rect } from './layout';

/** 늘 켜져 있는 장면 (지금 어느 화면인지 볼 때는 뺌). 준비 장면 boot도 그림을 다 받은 뒤까지 뒤에 남아 있음 */
export const ALWAYS_ON: ReadonlySet<string> = new Set(['lens', 'rotate']);

const KEY = 'dbr-lens';
export type LensSide = 'off' | 'right' | 'left';
export const LENS_NAMES: Record<LensSide, string> = { off: '끔', right: '오른쪽', left: '왼쪽' };

let side: LensSide = (() => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'right' || v === 'left' ? v : 'off';
  } catch {
    return 'off';
  }
})();

export function lensSide(): LensSide {
  return side;
}

export function setLensSide(v: LensSide): void {
  side = v;
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* 저장 못 해도 이번에는 바뀜 */
  }
}

/** 끔 → 오른쪽 → 왼쪽 → 끔 */
export function nextLensSide(v: LensSide): LensSide {
  return v === 'off' ? 'right' : v === 'right' ? 'left' : 'off';
}

export const LENS_ZOOM = 2;
const LENS_H = 264;
/** 화면 가장자리와의 사이 */
const EDGE = 16;
/** 크게 볼 자리와 돋보기 사이 (손가락에 가리지 않게) */
const GAP = 34;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * 손가락 자리 → 크게 볼 자리(spot)와 돋보기가 놓일 자리(box).
 * 돋보기는 손가락 위에, 위에 자리가 없으면 아래에. 둘은 겹치지 않고 화면 밖으로 나가지 않음
 */
export function lensView(x: number, y: number, W: number, H: number): { spot: Rect; box: Rect } {
  const [w, h] = [W - EDGE * 2, LENS_H];
  const [sw, sh] = [w / LENS_ZOOM, h / LENS_ZOOM];
  const spot = { x: clamp(x - sw / 2, 0, W - sw), y: clamp(y - sh / 2, 0, H - sh), w: sw, h: sh };
  const above = spot.y - GAP - h;
  return { spot, box: { x: EDGE, y: above >= EDGE ? above : spot.y + sh + GAP, w, h } };
}
