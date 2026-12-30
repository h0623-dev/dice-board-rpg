/**
 * 판 빠르기 재기 [제안 2026-12-30]: 판을 하는 동안 화면을 1초에 몇 번 그렸는지, 언제 멈칫했는지 셈.
 * 이 기기에 지난 판 것 하나만 적어 두고 설정 「휴대폰 점검」에서 보여 줌. 밖으로 보내지 않음.
 */
const KEY = 'dbr-pace';
/** 이보다 오래 안 그렸으면 다른 앱에 다녀온 것으로 봄 */
const AWAY = 3000;
/** 이보다 오래 안 그리면 멈칫한 것 (밀리초) */
export const STALL = 100;
/** 판 시작으로 치는 시간: 전투 그림을 받는 동안 */
const OPENING = 15_000;
/** 이보다 짧은 판은 적지 않음 (초) */
export const MIN_SEC = 20;

export interface PaceNote {
  at: string;
  sec: number;
  /** 1초에 그린 횟수 */
  fps: number;
  stalls: number;
  /** 가장 길게 멈칫한 시간 (밀리초) */
  longest: number;
  /** 판 시작 15초 동안 가장 길게 멈칫한 시간 */
  opening: number;
  /** 전투 그림을 받은 시간 (밀리초). 이미 있었으면 0, 다 못 받았으면 null */
  art: number | null;
  saver: boolean;
}

export class PaceMeter {
  private last: number | null = null;
  private frames = 0;
  private ms = 0;
  private stalls = 0;
  private longest = 0;
  private opening = 0;

  /** 화면을 한 번 그릴 때마다 */
  tick(now: number): void {
    const dt = this.last === null ? 0 : now - this.last;
    this.last = now;
    if (dt <= 0 || dt > AWAY) return;
    this.frames++;
    this.ms += dt;
    if (dt >= STALL) this.stalls++;
    this.longest = Math.max(this.longest, dt);
    if (this.ms <= OPENING) this.opening = Math.max(this.opening, dt);
  }

  /** 다른 앱에 다녀옴: 그동안은 세지 않음 */
  skip(): void {
    this.last = null;
  }

  get fps(): number {
    return this.ms ? Math.round((this.frames / this.ms) * 1000) : 0;
  }

  /** 적어 둘 값. 너무 짧은 판이면 null */
  note(at: string, saver: boolean, art: number | null): PaceNote | null {
    const sec = Math.round(this.ms / 1000);
    if (sec < MIN_SEC) return null;
    return { at, sec, fps: this.fps, stalls: this.stalls, longest: Math.round(this.longest), opening: Math.round(this.opening), art: art === null ? null : Math.round(art), saver };
  }
}

export function storePace(n: PaceNote | null): void {
  if (!n) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(n));
  } catch {
    /* 막힌 브라우저 */
  }
}

export function parsePace(raw: string | null): PaceNote | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<PaceNote> | null;
    const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
    if (!v || typeof v.at !== 'string' || ![v.sec, v.fps, v.stalls, v.longest, v.opening].every(num)) return null;
    return { at: v.at, sec: v.sec!, fps: v.fps!, stalls: v.stalls!, longest: v.longest!, opening: v.opening!, art: num(v.art) ? v.art : null, saver: v.saver === true };
  } catch {
    return null;
  }
}

export function loadPace(): PaceNote | null {
  try {
    return parsePace(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
