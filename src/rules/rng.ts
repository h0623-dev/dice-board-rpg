/**
 * 시드 고정 난수 (mulberry32).
 * 상태 하나(32비트 정수)만 가지므로 저장·복원이 쉬워 서버 판정과 리플레이에 쓸 수 있다.
 */
export class Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  static fromState(state: number): Rng {
    return new Rng(state);
  }

  get state(): number {
    return this.s;
  }

  /** 0 이상 1 미만 */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** min 이상 max 이하 정수 */
  int(min: number, max: number): number {
    if (max < min) throw new Error(`잘못된 범위: ${min}..${max}`);
    return min + Math.floor(this.next() * (max - min + 1));
  }

  die(sides: number): number {
    return this.int(1, sides);
  }

  dice(count: number, sides: number): number[] {
    return Array.from({ length: count }, () => this.die(sides));
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('빈 목록에서 고를 수 없습니다');
    return items[this.int(0, items.length - 1)];
  }
}
