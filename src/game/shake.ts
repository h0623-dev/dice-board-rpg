// 흔들어 굴리기 [제안 2026-12-29]: 휴대폰을 흔들다 멈추면 굴리기 단추를 누른 것과 같음.
// 주사위 눈은 규칙 엔진이 정하므로 흔드는 세기나 시간은 결과와 상관없음. 움직임은 이 기기 안에서만 읽고 저장하거나 보내지 않음.

const KEY = 'dbr-shake';

/** 이만큼(m/s²) 넘게 휙 움직여야 한 번으로 침 (걷기는 5 안팎) */
const JOLT = 11;
/** 휙과 휙 사이가 이보다 벌어지면 처음부터 다시 셈 */
const GAP = 400;
/** 방향을 바꿔 가며 이만큼 움직이면 흔드는 것 (두 번 왕복) */
const NEED = 4;
/** 흔들다 이만큼 잠잠하면 던진 것 */
const QUIET = 220;
/** 계속 흔들어도 이때는 던짐 */
const LONGEST = 1600;
/** 중력으로 여길 느린 움직임을 따라가는 빠르기 */
const SETTLE = 400;

export interface ShakeHandlers {
  /** 흔드는 동안 방향이 바뀔 때마다 (달그락) */
  rattle?: () => void;
  /** 멈춘 순간 */
  toss: () => void;
}

/** 움직임 값(중력 포함, m/s²)을 차례로 받아 흔들기를 알아봄 */
export class ShakeMeter {
  private last: number | null = null;
  private slow = [0, 0, 0];
  private way: number[] | null = null;
  private joltAt = -Infinity;
  private count = 0;
  private since = 0;
  /** 던진 뒤 손이 멈출 때까지는 새로 세지 않음 */
  private spent = false;

  constructor(private readonly on: ShakeHandlers) {}

  feed(x: number, y: number, z: number, t: number): void {
    const now = [x, y, z];
    const dt = this.last === null ? Infinity : t - this.last;
    this.last = t;
    // 처음이거나 다른 앱에 다녀왔으면 새로 시작
    if (dt > 500 || dt < 0) {
      this.slow = now;
      this.stop();
      this.spent = false;
      this.joltAt = -Infinity;
      return;
    }
    const k = dt / (SETTLE + dt);
    this.slow = this.slow.map((s, i) => s + (now[i] - s) * k);
    const move = now.map((v, i) => v - this.slow[i]);
    const turned = this.way === null || move.reduce((sum, v, i) => sum + v * this.way![i], 0) < 0;
    if (Math.hypot(...move) >= JOLT && turned) {
      if (t - this.joltAt > GAP) this.count = 0;
      if (this.count === 0) this.since = t;
      this.joltAt = t;
      this.way = move;
      if (this.spent) return;
      this.count++;
      if (this.count >= NEED) this.on.rattle?.();
    }
    const quiet = t - this.joltAt;
    if (this.spent) {
      if (quiet > GAP) this.spent = false;
    } else if (this.count >= NEED && (quiet >= QUIET || t - this.since >= LONGEST)) {
      this.stop();
      this.spent = true;
      this.on.toss();
    } else if (quiet > GAP) this.stop();
  }

  private stop(): void {
    this.count = 0;
    this.way = null;
  }
}

type MotionClass = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

function motion(): MotionClass | null {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window ? (window.DeviceMotionEvent as MotionClass) : null;
}

function store(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* 저장 못 하면 다음에 꺼져 있음 */
  }
}

/** 값이 든 움직임이 정말 오는지 (감지기가 없는 기기도 이름은 있음) */
function hears(ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const end = (ok: boolean) => {
      window.clearTimeout(timer);
      window.removeEventListener('devicemotion', hear);
      resolve(ok);
    };
    const hear = (e: DeviceMotionEvent) => typeof e.accelerationIncludingGravity?.x === 'number' && end(true);
    const timer = window.setTimeout(() => end(false), ms);
    window.addEventListener('devicemotion', hear);
  });
}

export const shake = {
  /** 손에 드는 기기이고 움직임을 알려 주는 브라우저인지 */
  get supported(): boolean {
    return motion() !== null && navigator.maxTouchPoints > 0;
  },

  get enabled(): boolean {
    try {
      return this.supported && localStorage.getItem(KEY) === 'on';
    } catch {
      return false;
    }
  },

  /** 켜기. 아이폰은 허락을 물으므로 손을 떼는 순간에 불러야 함 */
  async enable(): Promise<'on' | 'denied' | 'none'> {
    const m = motion();
    if (!m || !this.supported) return 'none';
    const allowed = m.requestPermission ? (await m.requestPermission().catch(() => 'denied')) === 'granted' : true;
    // 대답과 상관없이 움직임이 정말 오는지로 정함 (허락을 묻는 방식이 브라우저마다 다름)
    if (!(await hears(1200))) return allowed ? 'none' : 'denied';
    store(true);
    return 'on';
  },

  disable(): void {
    store(false);
  },

  /** 켜져 있으면 듣기 시작. 돌려준 함수로 그만 들음 */
  listen(on: ShakeHandlers): () => void {
    if (!this.enabled) return () => undefined;
    const meter = new ShakeMeter(on);
    const hear = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (a && typeof a.x === 'number' && typeof a.y === 'number' && typeof a.z === 'number') meter.feed(a.x, a.y, a.z, e.timeStamp || performance.now()); // 화면이 버벅여 늦게 받아도 움직인 때로 셈
    };
    // 아이폰은 게임을 새로 열 때마다 허락이 풀리므로 첫 누름에 다시 물음 (이미 허락했으면 조용히 지나감)
    const ask = () => void motion()?.requestPermission?.().catch(() => undefined);
    window.addEventListener('devicemotion', hear);
    window.addEventListener('touchend', ask, { once: true });
    return () => {
      window.removeEventListener('devicemotion', hear);
      window.removeEventListener('touchend', ask);
    };
  },
};
