// 카메라로 비추면 주소가 열리는 네모 무늬(정보무늬) [제안 2026-12-30]. 서버 없이 이 기기에서 만듦.
// 국제 표준(18004)의 바이트 방식, 크기 1~20. 브라우저·DOM 없이 글자만 다룸.

/** [y][x] 어두운 칸이면 true. 둘레에 밝은 칸 4줄을 비워 두고 그려야 읽힘 */
export type ScanCode = boolean[][];
export const SCAN_QUIET = 4;

/** 고침 수준: 낮음은 칸이 적고, 보통은 조금 가려져도 읽힘. 묶음마다 고침 글자 수와 묶음 수 (크기 1~20) */
const LEVELS = {
  low: {
    bits: 1,
    fix: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28],
    blocks: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8],
  },
  mid: {
    bits: 0,
    fix: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26],
    blocks: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16],
  },
} as const;
export type ScanLevel = keyof typeof LEVELS;
const MAX_VERSION = 20;
/** 이 크기를 넘으면 칸이 작아지므로 고침 수준을 낮춤 */
const ROOMY = 8;

/** 글자를 담을 수 있는 모든 칸 */
function rawModules(v: number): number {
  const n = Math.floor(v / 7) + 2;
  return (16 * v + 128) * v + 64 - (v >= 2 ? (25 * n - 10) * n - 55 : 0) - (v >= 7 ? 36 : 0);
}
const allWords = (v: number): number => Math.floor(rawModules(v) / 8);
const dataWords = (v: number, level: ScanLevel): number => allWords(v) - LEVELS[level].fix[v - 1] * LEVELS[level].blocks[v - 1];
const countBits = (v: number): number => (v < 10 ? 8 : 16);
const fits = (bytes: number, v: number, level: ScanLevel): boolean => 4 + countBits(v) + bytes * 8 <= dataWords(v, level) * 8;

/** 256개짜리 수 체계의 곱셈 */
function times(a: number, b: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) z = (z << 1) ^ ((z >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a);
  return z;
}

/** 고침 글자를 만드는 나눗수 */
function divisor(degree: number): number[] {
  const out: number[] = Array.from({ length: degree }, (_, i) => (i === degree - 1 ? 1 : 0));
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) out[j] = times(out[j], root) ^ (out[j + 1] ?? 0);
    root = times(root, 2);
  }
  return out;
}

function remainder(data: readonly number[], div: readonly number[]): number[] {
  const out: number[] = div.map(() => 0);
  for (const b of data) {
    const f = b ^ out.shift()!;
    out.push(0);
    div.forEach((d, i) => (out[i] ^= times(d, f)));
  }
  return out;
}

/** 담을 글 → 글자(8비트) 줄: 방식·길이·내용·채움 */
function pack(bytes: Uint8Array, v: number, level: ScanLevel): number[] {
  const bits: number[] = [];
  const put = (value: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, countBits(v));
  bytes.forEach((b) => put(b, 8));
  const room = dataWords(v, level) * 8;
  put(0, Math.min(4, room - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) put(pad, 8);
  return Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((n, b) => n * 2 + b, 0));
}

/** 묶음으로 나누어 고침 글자를 붙이고 번갈아 섞음 */
function weave(data: readonly number[], v: number, level: ScanLevel): number[] {
  const count = LEVELS[level].blocks[v - 1];
  const fix = LEVELS[level].fix[v - 1];
  const all = allWords(v);
  const short = count - (all % count);
  const base = Math.floor(all / count) - fix;
  const div = divisor(fix);
  let at = 0;
  const blocks = Array.from({ length: count }, (_, i) => {
    const part = data.slice(at, (at += base + (i < short ? 0 : 1)));
    return { part, extra: remainder(part, div) };
  });
  const out: number[] = [];
  for (let i = 0; i <= base; i++) for (const b of blocks) if (i < b.part.length) out.push(b.part[i]);
  for (let i = 0; i < fix; i++) for (const b of blocks) out.push(b.extra[i]);
  return out;
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** 읽기 어려운 정도: 같은 색이 길게 이어짐·네모로 뭉침·모서리 무늬와 닮음·한쪽 색이 많음 */
function penalty(m: ScanCode): number {
  const n = m.length;
  let bad = 0;
  let dark = 0;
  const line = (at: (i: number) => boolean) => {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && at(i) === at(i - 1)) run += 1;
      else {
        if (run >= 5) bad += run - 2;
        run = 1;
      }
    }
    let s = '0000';
    for (let i = 0; i < n; i++) s += at(i) ? '1' : '0';
    s += '0000';
    for (const p of ['00001011101', '10111010000']) for (let i = s.indexOf(p); i >= 0; i = s.indexOf(p, i + 1)) bad += 40;
  };
  for (let i = 0; i < n; i++) {
    line((x) => m[i][x]);
    line((y) => m[y][i]);
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (m[y][x]) dark += 1;
      if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) bad += 3;
    }
  return bad + Math.floor(Math.abs((dark / (n * n)) * 100 - 50) / 5) * 10;
}

/** 무늬 만들기. 크기·고침 수준을 정하지 않으면 읽기 좋은 것으로. 너무 길면 null */
export function scanCode(value: string, want?: { version: number; level: ScanLevel }): ScanCode | null {
  const bytes = new TextEncoder().encode(value);
  const versions = Array.from({ length: MAX_VERSION }, (_, i) => i + 1);
  const pick = (level: ScanLevel, max: number) => versions.slice(0, max).find((x) => fits(bytes.length, x, level));
  const roomy = pick('mid', ROOMY);
  const level: ScanLevel = want?.level ?? (roomy ? 'mid' : 'low');
  const v = want ? (fits(bytes.length, want.version, want.level) ? want.version : undefined) : (roomy ?? pick('low', MAX_VERSION));
  if (!v) return null;

  const n = v * 4 + 17;
  const m: ScanCode = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  /** 정해진 자리 (내용을 담지 않고 가리지도 않음) */
  const fixed: ScanCode = m.map((row) => [...row]);
  const set = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    m[y][x] = on;
    fixed[y][x] = true;
  };
  // 눈금 줄
  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  // 세 모서리의 큰 네모
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
  // 작은 네모들
  const count = v === 1 ? 0 : Math.floor(v / 7) + 2;
  const step = Math.floor((v * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const spots = Array.from({ length: count }, (_, i) => (i ? n - 7 - (count - 1 - i) * step : 6));
  spots.forEach((x, i) =>
    spots.forEach((y, j) => {
      if ((!i && !j) || (!i && j === count - 1) || (i === count - 1 && !j)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  // 고침 수준·가림 번호 (두 벌)
  const format = (mask: number) => {
    const data = (LEVELS[level].bits << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  // 크기 번호 (7부터)
  if (v >= 7) {
    let rem = v;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (v << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1;
      const [a, b] = [n - 11 + (i % 3), Math.floor(i / 3)];
      set(a, b, on);
      set(b, a, on);
    }
  }
  // 내용: 오른쪽 아래부터 두 줄씩 오르내리며
  const words = weave(pack(bytes, v, level), v, level);
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? n - 1 - k : k;
        if (fixed[y][x] || i >= words.length * 8) continue;
        m[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
        i += 1;
      }
  }
  // 가장 읽기 쉬운 가림을 고름
  const flip = (mask: number) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x];
  };
  const scores = MASKS.map((_, mask) => {
    flip(mask);
    format(mask);
    const score = penalty(m);
    flip(mask);
    return score;
  });
  const best = scores.indexOf(Math.min(...scores));
  flip(best);
  format(best);
  return m;
}
