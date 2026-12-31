import type { Game, Renderer } from 'phaser';
import { GAME_W } from './layout';

// 또렷한 화면 [제안 2026-12-31]. 게임 좌표는 너비 720 그대로 두고, 실제로 그리는 그림판만 휴대폰 화면의 점 수에 맞춤.
// 예전에는 720점으로 그린 뒤 브라우저가 1080~1440점으로 늘려 글자와 인물이 모두 조금씩 뿌옜음.
// 그리기 엔진이 화면에 바로 그릴 때 쓰는 자리(viewport, scissor)만 배율을 곱함. 따로 그리는 그림(자랑 그림 등)은 그대로.
// 느린 휴대폰에서는 저절로 한 단계씩 낮추고 기억함.

/** 가장 크게: 너비 1440점 */
export const SHARP_MAX = 2;
/** 느릴 때 차례로 내려가는 배율 */
export const SHARP_STEPS = [SHARP_MAX, 1.5, 1] as const;
const KEY = 'dbr-sharp';

/** 화면에 보이는 너비(css)와 점 밀도로 정하는 배율. 1보다 작게는 줄이지 않음 */
export function sharpScale(cssWidth: number, density: number, cap: number): number {
  const want = (cssWidth * density) / GAME_W;
  return Math.max(1, Math.min(Number.isFinite(want) ? want : 1, cap));
}

/** 지금 상한보다 한 단계 아래. 더 내려갈 곳이 없으면 null */
export function stepDown(now: number): number | null {
  return SHARP_STEPS.find((s) => s < now - 0.01) ?? null;
}

/** 고르지 않았을 때의 상한. 메모리가 작은 휴대폰(2기가 이하. 알려 주는 브라우저에서만)은 가볍게 시작 */
export const firstCap = (memoryGb: number | undefined): number => (memoryGb !== undefined && memoryGb <= 2 ? 1 : SHARP_MAX);

function load(): number {
  const first = firstCap((navigator as unknown as { deviceMemory?: number }).deviceMemory);
  try {
    const saved = localStorage.getItem(KEY);
    return saved !== null && (SHARP_STEPS as readonly number[]).includes(Number(saved)) ? Number(saved) : first;
  } catch {
    return first;
  }
}

let cap = SHARP_MAX as number;
let apply: () => void = () => undefined;
let light: () => boolean = () => false;

/** 「또렷한 화면」이 켜져 있나 (끄면 예전처럼 720점) */
export const sharpOn = (): boolean => cap > 1;

/** 저장된 값을 읽어 맞춤 (기록을 모두 지운 뒤에도) */
export function readSharp(): void {
  cap = load();
  apply();
}

export function setSharpCap(value: number): void {
  cap = value;
  try {
    localStorage.setItem(KEY, `${value}`);
  } catch {
    // 막힌 브라우저: 켜 둔 동안만
  }
  apply();
}

/** 절전을 켜고 끈 뒤 다시 맞춤 */
export const refreshSharp = (): void => apply();

/** 게임이 그리기 시작하기 전에 한 번. saver: 절전이면 720점으로 */
export function installSharp(game: Game, saver: () => boolean): void {
  const r = game.renderer as Renderer.WebGL.WebGLRenderer;
  const gl = r.gl as WebGLRenderingContext | undefined;
  if (!gl) return;
  cap = load();
  light = saver;
  const size = { x: 1, y: 1 };
  /** 지금 그리는 곳이 화면인가 (따로 그리는 그림이 아니라) */
  let screen = true;
  const bind = gl.bindFramebuffer.bind(gl);
  const viewport = gl.viewport.bind(gl);
  const scissor = gl.scissor.bind(gl);
  gl.bindFramebuffer = (target, fb) => {
    screen = !fb;
    bind(target, fb);
  };
  gl.viewport = (x, y, w, h) => (screen ? viewport(Math.round(x * size.x), Math.round(y * size.y), Math.round(w * size.x), Math.round(h * size.y)) : viewport(x, y, w, h));
  gl.scissor = (x, y, w, h) => {
    if (!screen) return scissor(x, y, w, h);
    // 두 끝을 따로 반올림해 옆 칸과 틈이 생기지 않게
    const [l, b] = [Math.floor(x * size.x), Math.floor(y * size.y)];
    scissor(l, b, Math.max(0, Math.ceil((x + w) * size.x) - l), Math.max(0, Math.ceil((y + h) * size.y) - b));
  };
  // 엔진은 이 값으로 위아래를 뒤집음: 게임 좌표의 높이를 알려 줌
  Object.defineProperty(gl, 'drawingBufferHeight', { configurable: true, get: () => Math.round(game.canvas.height / size.y) });

  apply = () => {
    const { width: W, height: H } = game.scale.baseSize;
    const k = light() ? 1 : sharpScale(game.scale.displaySize.width, window.devicePixelRatio || 1, cap);
    const [w, h] = [Math.round(W * k), Math.round(H * k)];
    if (game.canvas.width === w && game.canvas.height === h && size.x === w / W) return;
    game.canvas.width = w;
    game.canvas.height = h;
    size.x = w / W;
    size.y = h / H;
    r.resize(W, H);
  };
  game.scale.on('resize', apply);
  apply();
  watch(game);
}

/** 한 장면에 걸린 시간이 이보다 길면(1초 40번 아래) 버거운 것 */
const SLOW_MS = 25;
/** 한 번에 살피는 장면 수 */
export const WINDOW = 120;

/**
 * 버거우면 한 단계 낮추고, 낮춰도 빨라지지 않으면(그림판 크기 탓이 아님: 휴대폰이 1초 30번으로 묶어 둔 때 등) 되돌린 뒤 그만둠.
 * 가운데 값으로 보므로 그림을 받거나 장면을 바꾸느라 잠깐 멈춘 것은 세지 않음
 */
export class Tuner {
  private run: number[] = [];
  private slow = 0;
  private before: { cap: number; mid: number } | null = null;
  done = false;

  /** 장면 하나에 걸린 시간을 넣음. 바꿀 상한이 있으면 돌려줌 */
  feed(ms: number, now: number): number | null {
    if (this.done || this.run.push(ms) < WINDOW) return null;
    const mid = this.run.sort((a, b) => a - b)[WINDOW >> 1];
    this.run = [];
    if (mid <= SLOW_MS) {
      this.slow = 0;
      this.before = null;
      return null;
    }
    // 한 번 버거운 것은 봐줌
    if (++this.slow < 2) return null;
    this.slow = 0;
    if (this.before && mid > this.before.mid * 0.85) {
      this.done = true;
      return this.before.cap;
    }
    const next = stepDown(now);
    if (next === null) {
      this.done = true;
      return null;
    }
    this.before = { cap: now, mid };
    return next;
  }
}

function watch(game: Game): void {
  const tuner = new Tuner();
  let last = 0;
  game.events.on('poststep', () => {
    const now = performance.now();
    const ms = now - last;
    last = now;
    if (cap <= 1 || light() || document.hidden || (tuner.done && cap > 1)) return;
    // 화면이 작아 배율이 상한보다 낮으면 지금 배율부터
    const next = tuner.feed(ms, Math.min(cap, game.canvas.width / GAME_W));
    if (next !== null) setSharpCap(SHARP_STEPS.find((x) => x <= next + 0.01) ?? next);
  });
}
