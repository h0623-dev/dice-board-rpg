import type { Scene } from 'phaser';

/**
 * 효과음: 녹음 파일 없이 Web Audio로 그 자리에서 만듦 (주사위 부딪는 딱 소리, 굴러가는 달그락, 판정 쿵, 돌진 휙).
 * 원작에서 팬들이 가장 그리워한 것이 주사위 굴림 소리 (docs/reference-analysis.md 2절).
 * 켬·끔은 이 기기에 저장. Web Audio가 없으면(일부 브라우저) 조용히 넘어감.
 */
const KEY = 'dice-sfx';

let noise: AudioBuffer | null = null;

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
  src.connect(band).connect(g).connect(ctx.destination);
  src.start(at, Math.random() * 0.4, dur + 0.02);
}

export const sfx = {
  enabled: (() => {
    try {
      return localStorage.getItem(KEY) !== 'off';
    } catch {
      return true;
    }
  })(),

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
    osc.connect(g).connect(ctx.destination);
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
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t, 0, 0.3);
  },
};
