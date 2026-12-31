/**
 * 구르는 주사위 그림의 셈: 정육면체 여섯 면의 방향과 눈, 회전. 그리기와 분리된 순수 함수라 시험할 수 있음.
 * 좌표는 화면과 같음 (x 오른쪽, y 아래, z 보는 사람 쪽)
 */
export type Vec = readonly [number, number, number];

export interface CubeFace {
  /** 눈 */
  v: number;
  /** 면이 향한 쪽 */
  n: Vec;
  /** 면의 오른쪽과 아래쪽 */
  r: Vec;
  d: Vec;
}

/** value가 정면인 주사위의 여섯 면. 마주 보는 면의 합은 7 (6보다 큰 눈이면 정면만 그 눈) */
export function cubeFaces(value: number): CubeFace[] {
  const front = value >= 1 && value <= 6 ? value : 1;
  // 정면과 뒷면이 아닌 네 눈을 서로 마주 보는 두 쌍으로
  const [a, b] = [1, 2, 3].filter((v) => v !== front && 7 - v !== front);
  return [
    { v: value, n: [0, 0, 1], r: [1, 0, 0], d: [0, 1, 0] },
    { v: 7 - front, n: [0, 0, -1], r: [-1, 0, 0], d: [0, 1, 0] },
    { v: a, n: [1, 0, 0], r: [0, 0, -1], d: [0, 1, 0] },
    { v: 7 - a, n: [-1, 0, 0], r: [0, 0, 1], d: [0, 1, 0] },
    { v: b, n: [0, 1, 0], r: [1, 0, 0], d: [0, 0, -1] },
    { v: 7 - b, n: [0, -1, 0], r: [1, 0, 0], d: [0, 0, 1] },
  ];
}

export function unitVec(v: Vec): Vec {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** 축 둘레로 돌림 (라디안) */
export function spin(v: Vec, axis: Vec, a: number): Vec {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const dot = (v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2]) * (1 - c);
  return [
    v[0] * c + (axis[1] * v[2] - axis[2] * v[1]) * s + axis[0] * dot,
    v[1] * c + (axis[2] * v[0] - axis[0] * v[2]) * s + axis[1] * dot,
    v[2] * c + (axis[0] * v[1] - axis[1] * v[0]) * s + axis[2] * dot,
  ];
}

/** 면의 네 귀 (-1~1) */
export const CORNERS: readonly (readonly [number, number])[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

const R = 0.34;
/** 귀가 둥근 네모 (귀마다 네 점) */
export const ROUND: readonly (readonly [number, number])[] = CORNERS.flatMap(([cx, cy], i) =>
  [0, 1, 2, 3].map((k) => {
    const a = Math.PI + (i + k / 3) * (Math.PI / 2);
    return [cx * (1 - R) + Math.cos(a) * R, cy * (1 - R) + Math.sin(a) * R] as const;
  }),
);

/** 눈 하나 (반지름 1인 열두 모 동그라미) */
export const DOT: readonly (readonly [number, number])[] = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2), Math.sin((i / 12) * Math.PI * 2)] as const);
