// 긴 밤이 다가오는 판 [제안 2026-12-30, 꾸밈만]: 판이 길어질수록 낮 → 노을 → 밤. 화면과 무관한 순수 코드 (시험 tests/night.test.ts).
// 그리는 것은 field/NightSky.ts. 칸과 말은 어둡게 하지 않고 바닥 그림만 저묾.
import { distanceToGoal, playerDistance, type GameState } from '../rules';

/** 이 기기에 저장, 처음에는 켜져 있음 */
const KEY = 'dbr-night';

export function loadNight(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

export function storeNight(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // 막힌 브라우저: 이번 판만
  }
}

/** 한 바퀴에 보통 나아가는 칸. 이만큼씩 가서 탑에 닿을 때쯤 한밤이 됨 */
const PER_ROUND = 5;
/** 남은 길이 이 비율 아래면 한밤 */
const NEAR = 0.15;

const unit = (n: number) => Math.max(0, Math.min(1, n));

/** 밤이 얼마나 깊었나 (0 한낮 ~ 1 한밤): 지나온 바퀴와 맨 앞사람이 걸어온 길 가운데 더 깊은 쪽 */
export function nightLevel(s: GameState): number {
  const whole = distanceToGoal(s.map, s.map.start);
  if (!(whole > 0)) return 0;
  const byRound = (s.turn.round - 1) / (whole / PER_ROUND);
  const left = Math.min(...s.players.map((p) => playerDistance(s, p.id)));
  const byLead = Number.isFinite(left) ? (1 - left / whole) / (1 - NEAR) : 0;
  return unit(Math.max(byRound, byLead));
}

/** 밤은 되돌아가지 않음: 맨 앞사람이 출발점으로 밀려나도 그대로. 앞 장면으로 돌아갔을 때(무르기·다시보기)만 다시 셈 */
export class NightClock {
  private turn = -1;
  private level = 0;

  at(s: GameState): number {
    const now = nightLevel(s);
    this.level = s.turn.number >= this.turn ? Math.max(this.level, now) : now;
    this.turn = s.turn.number;
    return this.level;
  }
}

/** 바닥 그림에 곱하는 색 (흰색이면 그대로) */
const SKY: readonly [level: number, color: number][] = [
  [0, 0xffffff],
  [0.2, 0xfff4e2],
  [0.45, 0xffc894],
  [0.65, 0xbd86a6],
  [0.85, 0x5f62a0],
  [1, 0x424e8c],
];
/** 첫 등불이 켜진 뒤: 따뜻한 새벽빛 */
export const DAWN = 0xffefcf;

export function mixColor(a: number, b: number, k: number): number {
  const ch = (sh: number) => Math.round(((a >> sh) & 0xff) + (((b >> sh) & 0xff) - ((a >> sh) & 0xff)) * k) << sh;
  return ch(16) | ch(8) | ch(0);
}

export function skyColor(level: number): number {
  const v = unit(level);
  const i = Math.max(1, SKY.findIndex(([at]) => at >= v));
  const [[a, from], [b, to]] = [SKY[i - 1], SKY[i]];
  return mixColor(from, to, (v - a) / (b - a));
}

/** 말이 든 등불의 밝기: 노을이 질 때 켜져 한밤에 가장 밝음 */
export function lampLight(level: number): number {
  return unit((level - 0.35) / 0.55);
}
