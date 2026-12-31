import type { Scene } from 'phaser';

/**
 * 효과음: 녹음 파일 없이 Web Audio로 그 자리에서 만듦 (주사위 부딪는 딱 소리, 굴러가는 달그락, 판정 쿵, 돌진 휙,
 * 전쟁 북 둥, 말 발걸음과 등불 화륵, 차례·승리 나팔 — 기획서 18절 사운드).
 * 원작에서 팬들이 가장 그리워한 것이 주사위 굴림 소리 (docs/reference-analysis.md 2절).
 * 켬·끔은 이 기기에 저장. Web Audio가 없으면(일부 브라우저) 조용히 넘어감.
 */
const KEY = 'dice-sfx';

const VOL_KEY = 'dice-sfx-volume';

/** 효과음 크기 [제안]: 아주 작게 · 작게 · 보통(예전 크기) */
export const SFX_VOLUMES = [
  { name: '아주 작게', gain: 0.25 },
  { name: '작게', gain: 0.5 },
  { name: '보통', gain: 1 },
] as const;

let noise: AudioBuffer | null = null;
let master: GainNode | null = null;

/** 모든 소리가 지나가는 크기 조절 마디 */
function out(ctx: AudioContext): AudioNode {
  if (!master || master.context !== ctx) {
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  master.gain.value = SFX_VOLUMES[sfx.volume].gain;
  return master;
}

/** 효과음이 모두 지나가는 마디 (판 영상에 소리를 담을 때). 소리를 못 내는 기기면 null */
export function sfxOut(scene: Scene): AudioNode | null {
  const ctx = (scene.sound as unknown as { context?: AudioContext }).context;
  return ctx ? out(ctx) : null;
}

function context(scene: Scene): AudioContext | null {
  const ctx = (scene.sound as unknown as { context?: AudioContext }).context;
  if (!ctx || !sfx.enabled) return null;
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  const len = Math.floor(ctx.sampleRate * 0.5);
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

/** 짧은 잡음 한 번 (주파수 대역·길이·세기) */
function burst(ctx: AudioContext, at: number, freq: number, q: number, dur: number, gain: number): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = freq;
  band.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(band).connect(g).connect(out(ctx));
  src.start(at, Math.random() * 0.4, dur + 0.02);
}

/** 오르는 다섯 음 (반음 수) */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** 맑은 음 하나 */
function tone(ctx: AudioContext, at: number, freq: number, type: OscillatorType, dur: number, gain: number): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out(ctx));
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

/** 낮게 떨어지는 울림 (심장·북·땅 울림) */
function thump(ctx: AudioContext, at: number, freq: number, gain: number): void {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.45, at + 0.2);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
  osc.connect(g).connect(out(ctx));
  osc.start(at);
  osc.stop(at + 0.28);
}

export const sfx = {
  enabled: (() => {
    try {
      return localStorage.getItem(KEY) !== 'off';
    } catch {
      return true;
    }
  })(),

  /** SFX_VOLUMES 번호 (기본 보통) */
  volume: (() => {
    try {
      const v = Number(localStorage.getItem(VOL_KEY));
      return Number.isInteger(v) && v >= 0 && v < SFX_VOLUMES.length && localStorage.getItem(VOL_KEY) !== null ? v : SFX_VOLUMES.length - 1;
    } catch {
      return SFX_VOLUMES.length - 1;
    }
  })() as number,

  /** 다음 크기로 (보통 다음은 아주 작게) */
  nextVolume(): number {
    sfx.volume = (sfx.volume + 1) % SFX_VOLUMES.length;
    try {
      localStorage.setItem(VOL_KEY, String(sfx.volume));
    } catch {
      /* 저장 못 해도 이번 판은 바뀜 */
    }
    return sfx.volume;
  },

  toggle(): boolean {
    sfx.enabled = !sfx.enabled;
    try {
      localStorage.setItem(KEY, sfx.enabled ? 'on' : 'off');
    } catch {
      /* 저장 못 해도 이번 판은 바뀜 */
    }
    return sfx.enabled;
  },

  /** 주사위가 판에 닿는 딱 소리 (strength 0~1) */
  clack(scene: Scene, strength = 1): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    burst(ctx, t, 2600 + Math.random() * 1400, 6, 0.045, 0.35 * strength);
    burst(ctx, t, 900 + Math.random() * 300, 3, 0.03, 0.18 * strength);
  },

  /** 주사위가 멈추는 딱 + 맑은 울림. step이 오를수록 높아짐 (한 개씩 멈출 때마다 쌓이는 느낌) */
  dieStop(scene: Scene, step = 0): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    burst(ctx, t, 2400 + Math.random() * 600, 5, 0.05, 0.42);
    burst(ctx, t, 420, 1.6, 0.06, 0.3);
    const freq = 523 * Math.pow(2, SCALE[Math.min(step, SCALE.length - 1)] / 12);
    tone(ctx, t, freq, 'triangle', 0.16, 0.13);
    tone(ctx, t, freq * 2, 'sine', 0.22, 0.05);
  },

  /** 승부를 가르는 주사위: 심장 소리 두근두근 (ms 동안) */
  heart(scene: Scene, ms: number): void {
    const ctx = context(scene);
    if (!ctx) return;
    const n = Math.max(1, Math.round(ms / 420));
    for (let i = 0; i < n; i++) {
      const at = ctx.currentTime + (i * ms) / n / 1000;
      thump(ctx, at, 78, 0.55);
      thump(ctx, at + 0.13, 62, 0.4);
    }
  },

  /** 점수가 꽂히는 쾅. power 0~1 */
  slam(scene: Scene, power = 0.6): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    thump(ctx, t, 130 + power * 40, 0.5 + power * 0.35);
    burst(ctx, t, 1400, 0.8, 0.09, 0.22 + power * 0.2);
    tone(ctx, t, 784, 'triangle', 0.3, 0.08);
    tone(ctx, t, 1175, 'sine', 0.36, 0.05);
  },

  /** 굴러가는 동안 달그락 (몇 번 연달아) */
  rattle(scene: Scene, ms: number): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = Math.max(3, Math.round(ms / 70));
    for (let i = 0; i < n; i++) {
      const at = t + (i / n) * (ms / 1000) + Math.random() * 0.02;
      burst(ctx, at, 2000 + Math.random() * 2200, 5, 0.03, 0.12 + 0.1 * (1 - i / n));
    }
  },

  /** 승패가 찍히는 쿵 */
  stamp(scene: Scene): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(g).connect(out(ctx));
    osc.start(t);
    osc.stop(t + 0.3);
    burst(ctx, t, 500, 1.2, 0.12, 0.25);
  },

  /** 돌진하는 휙 */
  whoosh(scene: Scene): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    src.connect(f).connect(g).connect(out(ctx));
    src.start(t, 0, 0.3);
  },

  /** 전쟁 북 「둥」 (굴리기 단추) */
  drum(scene: Scene): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(g).connect(out(ctx));
    osc.start(t);
    osc.stop(t + 0.52);
    // 북 가죽 치는 소리
    burst(ctx, t, 180, 0.8, 0.09, 0.45);
  },

  /** 말이 발판에 내려앉는 톡 + 등불 켜지는 작은 화륵. n이 있으면 걸음마다 음이 오름, last면 묵직하게 */
  step(scene: Scene, n?: number, last = false): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    if (n !== undefined) tone(ctx, t, 330 * Math.pow(2, SCALE[Math.min(n, SCALE.length - 1)] / 12), 'triangle', last ? 0.32 : 0.12, last ? 0.12 : 0.07);
    if (last) thump(ctx, t, 120, 0.42);
    burst(ctx, t, 700 + Math.random() * 200, 2, 0.05, 0.16);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(1800, t + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(f).connect(g).connect(out(ctx));
    src.start(t + 0.03, Math.random() * 0.2, 0.22);
  },

  /** 짧은 나팔: 차례 시작은 두 음, 승리는 세 음 오르는 화음 */
  horn(scene: Scene, win = false): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = win ? [392, 494, 587, 784] : [392, 587];
    const len = win ? 0.16 : 0.13;
    notes.forEach((freq, i) => {
      const at = t + i * len;
      const end = at + (i === notes.length - 1 ? len * 3.5 : len * 1.1);
      for (const [mul, vol] of [[1, 0.14], [2, 0.05], [3, 0.025]] as const) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq * mul;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(vol, at + 0.025);
        g.gain.setValueAtTime(vol, end - 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(lp).connect(g).connect(out(ctx));
        osc.start(at);
        osc.stop(end + 0.02);
      }
    });
  },
};
