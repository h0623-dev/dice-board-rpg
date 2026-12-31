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
let last: GainNode | null = null;
let hall: ConvolverNode | null = null;

/** 모든 소리가 지나가는 크기 조절 마디 */
function out(ctx: AudioContext): AudioNode {
  if (!master || master.context !== ctx) {
    master = ctx.createGain();
    // 여러 소리가 겹쳐도 찢어지지 않게 큰 소리만 눌러 줌
    const soft = ctx.createDynamicsCompressor();
    soft.threshold.value = -12;
    soft.ratio.value = 12;
    soft.attack.value = 0.001;
    soft.release.value = 0.16;
    // 배경 음악과 겹쳐도 한계를 넘지 않게 조금 낮춰 내보냄
    last = ctx.createGain();
    last.gain.value = 0.85;
    master.connect(soft).connect(last).connect(ctx.destination);
  }
  master.gain.value = SFX_VOLUMES[sfx.volume].gain;
  return master;
}

/** 효과음이 모두 지나가는 마디 (판 영상에 소리를 담을 때). 소리를 못 내는 기기면 null */
export function sfxOut(scene: Scene): AudioNode | null {
  const ctx = (scene.sound as unknown as { context?: AudioContext }).context;
  if (!ctx) return null;
  out(ctx);
  return last;
}

/** 넓은 곳에서 울리는 여운 (큰 순간에만 씀). 울림 모양은 한 번만 만듦 */
function echo(ctx: AudioContext): AudioNode {
  if (hall && hall.context === ctx) return hall;
  const len = Math.floor(ctx.sampleRate * 1.1);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  hall = ctx.createConvolver();
  hall.buffer = buf;
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  hall.connect(wet).connect(out(ctx));
  return hall;
}

/** 쇠가 부딪치는 울림: 서로 어긋난 음 여럿 */
function clang(ctx: AudioContext, at: number, freq: number, dur: number, gain: number): void {
  [1, 2.41, 3.77, 5.19].forEach((mul, i) => tone(ctx, at, freq * mul, i ? 'sine' : 'triangle', dur / (1 + i * 0.5), gain / (1 + i * 0.7), echo(ctx)));
}

/** 금관 한 음: 밝아졌다 어두워지는 톱니파 둘을 살짝 어긋나게 */
function brass(ctx: AudioContext, at: number, freq: number, dur: number, gain: number): void {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(500, at);
  lp.frequency.exponentialRampToValueAtTime(3000, at + 0.05);
  lp.frequency.exponentialRampToValueAtTime(900, at + dur);
  const g = quiet(ctx);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.03);
  g.gain.setValueAtTime(gain, at + Math.max(0.04, dur - 0.12));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  lp.connect(g);
  g.connect(out(ctx));
  g.connect(echo(ctx));
  for (const off of [-4, 5]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.detune.value = off;
    osc.connect(lp);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }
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

/** 소리 하나의 크기 마디. 처음 값이 1이면 소리가 시작되는 순간 「틱」 하고 튀므로 0에서 시작 */
function quiet(ctx: AudioContext): GainNode {
  const g = ctx.createGain();
  g.gain.value = 0;
  return g;
}

/** 짧은 잡음 한 번 (주파수 대역·길이·세기) */
function burst(ctx: AudioContext, at: number, freq: number, q: number, dur: number, gain: number): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = freq;
  band.Q.value = q;
  const g = quiet(ctx);
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(band).connect(g).connect(out(ctx));
  src.start(at, Math.random() * 0.4, dur + 0.02);
}

/** 오르는 다섯 음 (반음 수) */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** 맑은 음 하나. wet이 있으면 여운도 */
function tone(ctx: AudioContext, at: number, freq: number, type: OscillatorType, dur: number, gain: number, wet?: AudioNode): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = quiet(ctx);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out(ctx));
  if (wet) g.connect(wet);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

/** 낮게 떨어지는 울림 (심장·북·땅 울림) */
function thump(ctx: AudioContext, at: number, freq: number, gain: number): void {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.45, at + 0.2);
  const g = quiet(ctx);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
  osc.connect(g).connect(out(ctx));
  osc.start(at);
  osc.stop(at + 0.28);
}

/** 무기 소리의 갈래: 날붙이 · 묵직한 것 · 마법 · 찌르기와 활 */
export type HitKind = 'blade' | 'heavy' | 'magic' | 'pierce';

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

  /** 단추를 누르는 짧은 나무 소리. 큰 단추(strong)는 조금 더 낮고 묵직하게 */
  tap(scene: Scene, strong = false): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const f = (strong ? 330 : 470) * (0.97 + Math.random() * 0.06);
    burst(ctx, t, strong ? 1500 : 2200, 3, 0.018, strong ? 0.4 : 0.28);
    tone(ctx, t, f, 'triangle', 0.06, strong ? 0.12 : 0.075);
    tone(ctx, t, f * 2.7, 'sine', 0.03, 0.03);
  },

  /** 켬끔 단추: 켜면 올라가는 두 음, 끄면 내려가는 두 음 */
  flip(scene: Scene, on: boolean): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const [a, b] = on ? [440, 660] : [520, 350];
    tone(ctx, t, a, 'triangle', 0.05, 0.09);
    tone(ctx, t + 0.055, b, 'triangle', 0.09, 0.09);
    burst(ctx, t, 1900, 3, 0.015, 0.2);
  },

  /** 주사위가 판에 닿는 딱 소리 (strength 0~1) */
  clack(scene: Scene, strength = 1): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    burst(ctx, t, 2600 + Math.random() * 1400, 6, 0.045, 1.5 * strength);
    burst(ctx, t, 900 + Math.random() * 300, 3, 0.03, 0.9 * strength);
  },

  /** 주사위가 멈추는 딱 + 맑은 울림. step이 오를수록 높아짐 (한 개씩 멈출 때마다 쌓이는 느낌) */
  dieStop(scene: Scene, step = 0): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    burst(ctx, t, 2400 + Math.random() * 600, 5, 0.05, 1.3);
    burst(ctx, t, 420, 1.6, 0.06, 0.9);
    const freq = 523 * Math.pow(2, SCALE[Math.min(step, SCALE.length - 1)] / 12);
    tone(ctx, t, freq, 'triangle', 0.16, 0.13);
    tone(ctx, t, freq * 2, 'sine', 0.22, 0.05);
  },

  /** 이야기에서 말할 때의 짧은 목소리. 사람마다 높이가 다름 */
  talk(scene: Scene, who: string): void {
    const ctx = context(scene);
    if (!ctx) return;
    let seed = 7;
    for (const ch of who) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
    const freq = 190 + (seed % 12) * 26 + Math.random() * 22;
    tone(ctx, ctx.currentTime, freq, 'triangle', 0.07, 0.09);
    tone(ctx, ctx.currentTime, freq * 2.02, 'sine', 0.05, 0.03);
  },

  /** 카드가 앞면으로 뒤집히는 순간: 쾅 + 오르는 종소리 (영웅이면 금관을 더함) */
  reveal(scene: Scene, hero = false): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    thump(ctx, t, 150, 0.55);
    burst(ctx, t, 3200, 0.7, 0.16, 0.4);
    [0, 4, 7, 12, 16, 19].forEach((n, i) => tone(ctx, t + 0.05 + i * 0.055, 523 * Math.pow(2, n / 12), 'triangle', 0.5, 0.1, echo(ctx)));
    if (hero) [0, 4, 7, 12].forEach((n, i) => brass(ctx, t + 0.12 + (i > 1 ? 0.16 : 0), 262 * Math.pow(2, n / 12), 1.1, 0.07));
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
    thump(ctx, t, 130 + power * 40, 0.42 + power * 0.28);
    burst(ctx, t, 1400, 0.8, 0.09, 0.22 + power * 0.2);
    tone(ctx, t, 784, 'triangle', 0.3, 0.08, power > 0.7 ? echo(ctx) : undefined);
    tone(ctx, t, 1175, 'sine', 0.36, 0.05, power > 0.7 ? echo(ctx) : undefined);
  },

  /**
   * 무기가 맞는 소리 [제안 2026-12-31]: 날카로운 첫소리 + 무기마다 다른 몸통 + 낮은 울림을 겹침.
   * 칼·발톱은 쇳소리, 망치·돌진은 묵직하게, 마법은 반짝이며 터짐, 찌르기·활은 짧게. blocked면 막아 낸 쇳소리만
   */
  hit(scene: Scene, kind: HitKind, power = 1, blocked = false): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const p = Math.min(1.5, Math.max(0.4, power));
    burst(ctx, t, 3600 + Math.random() * 800, 1.2, 0.05, 0.26 * p);
    if (blocked) return clang(ctx, t, 640 + Math.random() * 60, 0.34, 0.16 * p);
    thump(ctx, t, kind === 'heavy' ? 170 : 140, (kind === 'heavy' ? 0.6 : 0.4) * p);
    if (kind === 'blade') {
      clang(ctx, t, 920 + Math.random() * 120, 0.26, 0.075 * p);
      burst(ctx, t + 0.012, 5200, 0.7, 0.12, 0.2 * p);
    } else if (kind === 'heavy') {
      burst(ctx, t, 220, 0.7, 0.2, 0.6 * p);
      burst(ctx, t + 0.03, 1100, 0.8, 0.14, 0.2 * p);
    } else if (kind === 'magic') {
      [0, 4, 7, 12, 16].forEach((k, i) => tone(ctx, t + i * 0.028, 880 * Math.pow(2, k / 12), 'sine', 0.3, 0.07 * p, echo(ctx)));
      burst(ctx, t, 520, 0.6, 0.24, 0.36 * p);
    } else burst(ctx, t, 900, 1.4, 0.07, 0.42 * p);
  },

  /** 이긴 순간 [제안 2026-12-31]: 북소리에 얹은 금관 화음 네 마디, 끝에 길게 */
  win(scene: Scene): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    const chords: [number, number, number[]][] = [
      [0, 0.17, [392, 494, 587]],
      [0.19, 0.17, [392, 494, 587]],
      [0.38, 0.3, [440, 554, 659]],
      [0.7, 1.25, [494, 622, 740, 988]],
    ];
    for (const [at, dur, notes] of chords) {
      thump(ctx, t + at, at > 0.6 ? 110 : 90, at > 0.6 ? 0.7 : 0.42);
      for (const f of notes) brass(ctx, t + at, f, dur, 0.05);
    }
    // 마지막 화음에 얹는 심벌과 반짝임
    burst(ctx, t + 0.7, 6500, 0.4, 0.48, 0.2);
    [0, 4, 7, 12].forEach((k, i) => tone(ctx, t + 0.8 + i * 0.07, 1976 * Math.pow(2, k / 12), 'sine', 0.4, 0.03, echo(ctx)));
  },

  /** 진 순간: 낮게 내려앉는 두 화음 */
  lose(scene: Scene): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    for (const f of [262, 311, 392]) brass(ctx, t, f, 0.42, 0.034);
    for (const f of [233, 277, 349]) brass(ctx, t + 0.46, f, 0.95, 0.03);
    thump(ctx, t + 0.46, 74, 0.4);
  },

  /** 굴러가는 동안 달그락 (몇 번 연달아) */
  rattle(scene: Scene, ms: number): void {
    const ctx = context(scene);
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = Math.max(3, Math.round(ms / 70));
    for (let i = 0; i < n; i++) {
      const at = t + (i / n) * (ms / 1000) + Math.random() * 0.02;
      burst(ctx, at, 2000 + Math.random() * 2200, 5, 0.03, 0.6 + 0.4 * (1 - i / n));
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
    const g = quiet(ctx);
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
    const g = quiet(ctx);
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
    const g = quiet(ctx);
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
    const g = quiet(ctx);
    g.gain.setValueAtTime(0.0001, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(f).connect(g).connect(out(ctx));
    src.start(t + 0.03, Math.random() * 0.2, 0.22);
  },

  /** 짧은 나팔: 차례 시작은 두 음, 퀴즈를 많이 맞히면 네 음 */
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
        const g = quiet(ctx);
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
