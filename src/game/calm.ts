import type { Game } from 'phaser';

/**
 * 절전 · 움직임 줄이기 [제안 2026-12-29]. 둘 다 이 기기에만 저장하고 승부에는 영향이 없음.
 * 절전: 화면을 1초에 30번만 그리고, 만지지 않고 쉬는 동안은 12번만. 만지면 곧바로 돌아옴
 * 움직임 줄이기: 흔들림·번쩍임·떠다니는 빛처럼 꾸밈으로 움직이는 것을 끔. 고르지 않았으면 휴대폰 설정을 따름
 */
const SAVER_KEY = 'dbr-saver';
const CALM_KEY = 'dbr-calm';

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, on: boolean): void {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    // 막힌 브라우저: 켜 둔 동안만
  }
}

/** 저장된 값이 있으면 그대로, 없으면 휴대폰의 「동작 줄이기」 설정 */
export function calmChoice(saved: string | null, phone: boolean): boolean {
  return saved === null ? phone : saved === '1';
}

let saver = false;
let still = false;

/** 저장된 값을 읽음 (기록을 모두 지운 뒤에도 불러 처음 값으로) */
export function readCalm(): void {
  saver = load(SAVER_KEY) === '1';
  still = calmChoice(load(CALM_KEY), typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}
readCalm();

export const saverOn = (): boolean => saver;
/** 꾸밈으로 움직이는 것을 끌까 */
export const calm = (): boolean => still;

export function setSaver(on: boolean): void {
  saver = on;
  store(SAVER_KEY, on);
  stayAwake();
}

export function setCalm(on: boolean): void {
  still = on;
  store(CALM_KEY, on);
}

/** 절전일 때 1초에 그리는 횟수 */
export const SAVER_FPS = 30;
/** 쉬는 동안 */
export const REST_FPS = 12;
/** 이만큼 만지지 않으면 쉬는 것으로 봄 (밀리초) */
export const REST_AFTER = 15_000;

/** 1초에 몇 번 그릴까. 0이면 제한 없음 */
export function paceFor(on: boolean, idleMs: number): number {
  return !on ? 0 : idleMs >= REST_AFTER ? REST_FPS : SAVER_FPS;
}

/** Phaser 시계(TimeStep)에서 쓰는 부분 */
export interface Loop {
  fpsLimit: number;
  hasFpsLimit: boolean;
  _limitRate: number;
  raf: { callback: (time: number) => void };
  step(time: number): void;
  stepLimitFPS(time: number): void;
}

/**
 * 돌아가는 중에 그리는 횟수를 바꿈 (Phaser 설정은 시작할 때만 받음).
 * 화면 주기의 배수와 꼭 맞으면 한 장씩 밀려 1초 20번이 되므로 간격을 조금 짧게 잡음
 */
export function setPace(loop: Loop, fps: number): void {
  loop.fpsLimit = fps;
  loop.hasFpsLimit = fps > 0;
  loop._limitRate = fps > 0 ? 1000 / fps - 4 : 0;
  loop.raf.callback = (fps > 0 ? loop.stepLimitFPS : loop.step).bind(loop);
}

let awakeAt = 0;

/** 만지지 않아도 화면이 바삐 움직이는 동안 부름 (봇 차례·전투·편성 시험) */
export function stayAwake(): void {
  awakeAt = performance.now();
}

export function installSaver(game: Game): void {
  const loop = game.loop as unknown as Loop;
  const apply = () => {
    const fps = paceFor(saver, performance.now() - awakeAt);
    if (fps !== loop.fpsLimit) setPace(loop, fps);
  };
  const touched = () => {
    stayAwake();
    if (game.isRunning) apply();
  };
  for (const e of ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'keydown']) window.addEventListener(e, touched, { capture: true, passive: true });
  game.events.on('step', apply);
}
