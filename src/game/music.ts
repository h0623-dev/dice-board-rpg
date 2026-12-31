import type { Game } from 'phaser';
import { ALWAYS_ON } from './lens';

/**
 * 배경 음악 [제안 2026-12-17]: 녹음 파일 없이 Web Audio로 그 자리에서 연주 (효과음과 같은 방식, 받을 파일 없음).
 * 곡 3개는 이 게임용으로 새로 지은 짧은 곡 (원작 음악은 옮기지 않음):
 *  - 「등불의 노래」 처음 화면·대기방 등 (D 도리안, 느린 피리 + 류트 뜯기)
 *  - 「행군」 판 위 (G 믹솔리디안, 가벼운 행진 + 북)
 *  - 「격돌」 전투 연출 중 (E 단조, 빠른 저음 + 전쟁 북)
 * 곡이 바뀌면 1초 동안 서로 겹쳐 바뀜. 크기는 끔·작게·보통 (이 기기에 저장, 기본 작게).
 */
export type Track = 'title' | 'field' | 'battle' | 'victory' | 'defeat';

const KEY = 'dice-music';
export const MUSIC_VOLUMES = [
  { name: '끔', gain: 0 },
  { name: '작게', gain: 0.5 },
  { name: '보통', gain: 1 },
] as const;
const BASE_GAIN = 0.16;

/** [마디 안 8분음표 위치, 음 높이(MIDI), 길이(8분음표 수)] */
type Note = [number, number, number];

interface Song {
  bpm: number;
  /** 마디마다 화음 (MIDI 세 음, 3옥타브 근처) */
  chords: number[][];
  /** 마디마다 가락 (없으면 반주만) */
  melody: Note[][];
  lead: 'flute' | 'pluck' | 'horn';
  drums: 'none' | 'march' | 'war';
  /** 반주 뜯기 모양 (화음 음 번호, 8분음표 8개. -1은 쉼) */
  arp: number[];
  bass: 'long' | 'walk' | 'drive';
  /** 한 번만 연주하고 처음 화면 곡으로 넘어감 (판이 끝날 때의 짧은 가락) */
  once?: boolean;
}

const CS4 = 61, BB4 = 70, CS5 = 73, A5 = 81, D4 = 62, E4 = 64, F4 = 65, FS4 = 66, G4 = 67, A4 = 69, B4 = 71, C5 = 72, D5 = 74, DS5 = 75, E5 = 76, F5 = 77, FS5 = 78, G5 = 79;

const SONGS: Record<Track, Song> = {
  // 판 끝 [제안 2026-12-17]: 이기면 밝은 나팔 가락, 지면 느린 피리 가락 (한 번만, 그 뒤 처음 화면 곡)
  victory: {
    bpm: 100,
    chords: [[50, 54, 57], [55, 59, 62], [57, 61, 64], [50, 54, 57]],
    melody: [
      [[0, A4, 1], [1, D5, 1], [2, FS5, 2], [4, A5, 4]],
      [[0, G5, 2], [2, FS5, 1], [3, E5, 1], [4, D5, 2], [6, B4, 2]],
      [[0, CS5, 2], [2, E5, 2], [4, A5, 2], [6, G5, 2]],
      [[0, FS5, 8]],
    ],
    lead: 'horn',
    drums: 'march',
    arp: [0, 1, 2, 1, 0, 1, 2, 1],
    bass: 'long',
    once: true,
  },
  defeat: {
    bpm: 70,
    chords: [[50, 53, 57], [46, 50, 53], [55, 58, 62], [57, 61, 64]],
    melody: [
      [[0, A4, 3], [3, G4, 1], [4, F4, 4]],
      [[0, F4, 2], [2, G4, 2], [4, D4, 4]],
      [[0, BB4, 3], [3, A4, 1], [4, G4, 4]],
      [[0, E4, 2], [2, CS4, 2], [4, A4, 4]],
    ],
    lead: 'flute',
    drums: 'none',
    arp: [0, -1, 1, -1, 2, -1, 1, -1],
    bass: 'long',
    once: true,
  },
  title: {
    bpm: 84,
    chords: [[50, 53, 57], [48, 52, 55], [55, 59, 62], [50, 53, 57], [53, 57, 60], [48, 52, 55], [57, 60, 64], [50, 53, 57]],
    melody: [
      [[0, A4, 2], [2, D5, 2], [4, C5, 1], [5, A4, 1], [6, G4, 2]],
      [[0, G4, 1], [1, A4, 1], [2, C5, 2], [4, E5, 3], [7, D5, 1]],
      [[0, D5, 3], [3, B4, 1], [4, G4, 2], [6, A4, 2]],
      [[0, F4, 2], [2, E4, 1], [3, D4, 5]],
      [[0, C5, 2], [2, F5, 2], [4, E5, 1], [5, D5, 1], [6, C5, 2]],
      [[0, E5, 3], [3, D5, 1], [4, C5, 2], [6, G4, 2]],
      [[0, A4, 2], [2, C5, 1], [3, B4, 1], [4, A4, 2], [6, E4, 2]],
      [[0, D4, 6]],
    ],
    lead: 'flute',
    drums: 'none',
    arp: [0, 2, 1, 2, 0, 2, 1, 2],
    bass: 'long',
  },
  field: {
    bpm: 108,
    chords: [[55, 59, 62], [53, 57, 60], [48, 52, 55], [55, 59, 62], [52, 55, 59], [48, 52, 55], [50, 54, 57], [55, 59, 62]],
    melody: [
      [[0, D5, 1], [1, D5, 1], [2, G5, 2], [4, F5, 1], [5, E5, 1], [6, D5, 2]],
      [[0, C5, 2], [2, A4, 1], [3, C5, 1], [4, F5, 4]],
      [[0, E5, 1], [1, D5, 1], [2, C5, 2], [4, G4, 2], [6, C5, 2]],
      [[0, B4, 2], [2, D5, 2], [4, G4, 4]],
      [[0, E5, 2], [2, G5, 2], [4, E5, 1], [5, D5, 1], [6, B4, 2]],
      [[0, C5, 2], [2, E5, 2], [4, G5, 2], [6, E5, 2]],
      [[0, A4, 2], [2, D5, 2], [4, FS5, 2], [6, E5, 2]],
      [[0, D5, 1], [1, B4, 1], [2, G4, 6]],
    ],
    lead: 'pluck',
    drums: 'march',
    arp: [0, -1, 1, 2, 0, -1, 1, 2],
    bass: 'walk',
  },
  battle: {
    bpm: 132,
    chords: [[52, 55, 59], [48, 52, 55], [50, 54, 57], [47, 51, 54]],
    melody: [
      [[0, E4, 2], [2, G4, 1], [3, B4, 1], [4, E5, 3], [7, D5, 1]],
      [[0, C5, 2], [2, B4, 1], [3, A4, 1], [4, G4, 4]],
      [[0, A4, 2], [2, B4, 1], [3, C5, 1], [4, D5, 2], [6, FS5, 2]],
      [[0, DS5, 2], [2, B4, 2], [4, FS4, 2], [6, B4, 2]],
    ],
    lead: 'horn',
    drums: 'war',
    arp: [0, 1, 2, 1, 0, 1, 2, 1],
    bass: 'drive',
  },
};

const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let noise: AudioBuffer | null = null;
let level: number = (() => {
  try {
    const v = localStorage.getItem(KEY);
    const n = Number(v);
    return v !== null && Number.isInteger(n) && n >= 0 && n < MUSIC_VOLUMES.length ? n : 1;
  } catch {
    return 1;
  }
})();

/** 지금 울리는 곡 */
interface Playing {
  track: Track;
  out: GainNode;
  /** 다음에 놓을 8분음표 시각·번호 */
  next: number;
  step: number;
}
let playing: Playing | null = null;
let wanted: Track | null = null;
/** 다 연주한 한 번짜리 곡 (같은 곡을 계속 원해도 처음 화면 곡으로) */
let doneOnce: Track | null = null;

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  const len = Math.floor(c.sampleRate * 0.4);
  noise = c.createBuffer(1, len, c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

function env(c: AudioContext, dest: AudioNode, t: number, attack: number, hold: number, release: number, peak: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  g.connect(dest);
  return g;
}

function osc(c: AudioContext, type: OscillatorType, f: number, t: number, end: number, dest: AudioNode, detune = 0): OscillatorNode {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.detune.value = detune;
  o.connect(dest);
  o.start(t);
  o.stop(end + 0.05);
  return o;
}

/** 류트처럼 뜯는 소리 */
function pluck(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(3200, t);
  lp.frequency.exponentialRampToValueAtTime(700, t + Math.min(dur, 0.6));
  const g = env(c, lp, t, 0.005, 0, Math.max(0.25, dur), peak);
  lp.connect(dest);
  osc(c, 'triangle', hz(m), t, t + dur + 0.3, g);
  osc(c, 'sine', hz(m + 12), t, t + dur + 0.3, env(c, g, t, 0.004, 0, 0.18, 0.4));
}

/** 숨결 섞인 피리 */
function flute(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  const g = env(c, dest, t, 0.06, Math.max(0, dur - 0.12), 0.25, peak);
  const o = osc(c, 'sine', hz(m), t, t + dur + 0.3, g);
  const vib = c.createOscillator();
  vib.frequency.value = 5.2;
  const depth = c.createGain();
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(hz(m) * 0.006, t + Math.min(0.4, dur));
  vib.connect(depth).connect(o.frequency);
  vib.start(t);
  vib.stop(t + dur + 0.35);
  osc(c, 'triangle', hz(m), t, t + dur + 0.3, env(c, g, t, 0.06, dur, 0.2, 0.25));
}

/** 짧고 굵은 나팔 */
function horn(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(500, t);
  lp.frequency.linearRampToValueAtTime(1800, t + 0.08);
  lp.frequency.linearRampToValueAtTime(1100, t + dur);
  lp.connect(dest);
  const g = env(c, lp, t, 0.03, Math.max(0, dur - 0.08), 0.15, peak);
  osc(c, 'sawtooth', hz(m), t, t + dur + 0.2, g, -6);
  osc(c, 'sawtooth', hz(m), t, t + dur + 0.2, g, 6);
}

function bassNote(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  lp.connect(dest);
  const g = env(c, lp, t, 0.01, Math.max(0, dur * 0.6), dur * 0.5, peak);
  osc(c, 'triangle', hz(m), t, t + dur + 0.1, g);
  osc(c, 'sawtooth', hz(m), t, t + dur + 0.1, env(c, g, t, 0.01, 0, 0.12, 0.3));
}

/** 화음을 길게 까는 부드러운 바탕 */
function pad(c: AudioContext, dest: AudioNode, chord: number[], t: number, dur: number, peak: number): void {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 800;
  lp.connect(dest);
  const g = env(c, lp, t, Math.min(0.6, dur / 3), dur * 0.5, dur * 0.4, peak);
  for (const m of chord) {
    osc(c, 'sawtooth', hz(m + 12), t, t + dur + 0.1, g, -8);
    osc(c, 'sawtooth', hz(m + 12), t, t + dur + 0.1, g, 8);
  }
}

function drum(c: AudioContext, dest: AudioNode, t: number, kind: 'low' | 'frame' | 'tick', peak: number): void {
  if (kind === 'low') {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    o.connect(env(c, dest, t, 0.003, 0, 0.32, peak));
    o.start(t);
    o.stop(t + 0.4);
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = kind === 'tick' ? 4200 : kind === 'frame' ? 1400 : 300;
  bp.Q.value = kind === 'tick' ? 3 : 1.2;
  src.connect(bp).connect(env(c, dest, t, 0.002, 0, kind === 'tick' ? 0.04 : 0.14, peak * (kind === 'low' ? 0.5 : 0.7)));
  src.start(t, Math.random() * 0.3, 0.3);
}

/** 8분음표 하나 놓기 */
function scheduleStep(c: AudioContext, p: Playing, t: number, eighth: number): void {
  const song = SONGS[p.track];
  const bars = song.chords.length;
  const bar = Math.floor(p.step / 8) % (bars * 2);
  const pos = p.step % 8;
  const chord = song.chords[bar % bars];
  const second = bar >= bars;
  if (song.once && p.step >= bars * 8) return; // 한 번만: 다 치고 나면 조용히 (곧 처음 화면 곡으로)
  const out = p.out;

  // 바탕 화음 (마디 처음)
  if (pos === 0) pad(c, out, chord, t, eighth * 8, p.track === 'battle' ? 0.035 : 0.05);
  // 반주 뜯기
  const ai = song.arp[pos];
  if (ai >= 0) pluck(c, out, chord[ai] + (pos >= 4 && p.track === 'title' ? 12 : 0), t, eighth * 1.6, p.track === 'battle' ? 0.12 : 0.16);
  // 저음
  if (song.bass === 'long' && (pos === 0 || pos === 4)) bassNote(c, out, chord[0] - 12 + (pos === 4 ? 7 : 0), t, eighth * 3.8, 0.35);
  if (song.bass === 'walk' && pos % 2 === 0) bassNote(c, out, chord[pos === 4 ? 2 : pos === 6 ? 1 : 0] - 12, t, eighth * 1.8, 0.32);
  if (song.bass === 'drive') bassNote(c, out, chord[0] - 12, t, eighth * 0.8, pos % 2 === 0 ? 0.36 : 0.24);
  // 북
  if (song.drums === 'march') {
    if (pos === 0 || pos === 4) drum(c, out, t, 'low', 0.32);
    if (pos === 2 || pos === 6) drum(c, out, t, 'frame', 0.22);
    if (pos % 2 === 1) drum(c, out, t, 'tick', 0.08);
  }
  if (song.drums === 'war') {
    if (pos === 0 || pos === 3 || pos === 4) drum(c, out, t, 'low', 0.45);
    if (pos === 2 || pos === 6) drum(c, out, t, 'frame', 0.32);
    if (pos === 7) {
      drum(c, out, t, 'frame', 0.2);
      drum(c, out, t + eighth / 2, 'frame', 0.24);
    }
  }
  // 가락: 첫 바퀴는 주 악기, 두 번째 바퀴는 처음 화면만 류트로 작게 (나머지는 반주만)
  const line = song.melody[bar % bars] ?? [];
  for (const [s, m, len] of line) {
    if (s !== pos) continue;
    if (!second) {
      if (song.lead === 'flute') flute(c, out, m + 12, t, eighth * len, 0.2);
      else if (song.lead === 'horn') horn(c, out, m, t, eighth * len, 0.13);
      else pluck(c, out, m + 12, t, eighth * len, 0.24);
    } else if (p.track === 'title') pluck(c, out, m + 12, t, eighth * len, 0.13);
  }
}

function tick(): void {
  const c = ctx;
  if (!c || !bus) return;
  bus.gain.value = BASE_GAIN * MUSIC_VOLUMES[level].gain;
  if (wanted !== doneOnce) doneOnce = null;
  if (playing && SONGS[playing.track].once && playing.step >= (SONGS[playing.track].chords.length + 1) * 8) doneOnce = playing.track;
  const want = wanted && wanted === doneOnce ? 'title' : wanted;
  const target = level > 0 ? want : null;
  if ((playing?.track ?? null) !== target) {
    if (playing) {
      const old = playing.out;
      old.gain.setTargetAtTime(0, c.currentTime, 0.3);
      setTimeout(() => old.disconnect(), 2500);
    }
    playing = null;
    if (target && c.state === 'running') {
      const out = c.createGain();
      out.gain.setValueAtTime(0, c.currentTime);
      out.gain.setTargetAtTime(1, c.currentTime, 0.35);
      out.connect(bus);
      // 한 번짜리 곡은 결과 나팔(효과음)이 끝난 뒤에
      playing = { track: target, out, next: c.currentTime + (SONGS[target].once ? 2.4 : 0.1), step: 0 };
    }
  }
  if (!playing || c.state !== 'running') return;
  const eighth = 60 / SONGS[playing.track].bpm / 2;
  // 화면이 오래 멈췄다 돌아오면 밀린 음은 건너뜀
  if (playing.next < c.currentTime - 0.2) playing.next = c.currentTime + 0.05;
  while (playing.next < c.currentTime + 0.35) {
    scheduleStep(c, playing, playing.next, eighth);
    playing.next += eighth;
    playing.step++;
  }
}

export const music = {
  get level(): number {
    return level;
  },
  /** 판 메뉴용 끄기·켜기: 끌 때 크기를 기억했다가 켤 때 되돌림 */
  toggle(): void {
    const back = (() => {
      try {
        return Number(localStorage.getItem(KEY + '-on')) || 1;
      } catch {
        return 1;
      }
    })();
    if (level > 0) {
      try {
        localStorage.setItem(KEY + '-on', String(level));
      } catch {
        /* 저장 못 해도 끔 */
      }
      level = 0;
    } else level = back >= 1 && back < MUSIC_VOLUMES.length ? back : 1;
    try {
      localStorage.setItem(KEY, String(level));
    } catch {
      /* 저장 못 해도 이번에는 바뀜 */
    }
    tick();
  },
  /** 다음 크기로 (끔 → 작게 → 보통 → 끔) */
  nextLevel(): number {
    level = (level + 1) % MUSIC_VOLUMES.length;
    try {
      localStorage.setItem(KEY, String(level));
    } catch {
      /* 저장 못 해도 이번에는 바뀜 */
    }
    tick();
    return level;
  },
};

/**
 * 게임에 연결: 지금 보이는 화면에 맞춰 곡을 고름. 판 화면은 bgmMood()로 판·전투를 알려 줌.
 * Web Audio가 없으면 조용히 넘어감.
 */
export function startMusic(game: Game): void {
  const c = (game.sound as unknown as { context?: AudioContext }).context;
  if (!c) return;
  ctx = c;
  bus = c.createGain();
  bus.gain.value = BASE_GAIN * MUSIC_VOLUMES[level].gain;
  bus.connect(c.destination);
  setInterval(() => {
    const scenes = game.scene.getScenes(true);
    // 판 위에서 규칙 안내를 열면 판 화면은 멈춤 상태 → 판 곡을 그대로 이어 감
    const field = game.scene.getScene('field') as unknown as ({ sys: { isActive(): boolean; isPaused(): boolean }; bgmMood?: () => Track | null } | null);
    const onField = !!field && (field.sys.isActive() || field.sys.isPaused());
    wanted = onField && field?.bgmMood ? field.bgmMood() : scenes.some((s) => s.scene.key !== 'boot' && !ALWAYS_ON.has(s.scene.key)) ? 'title' : null;
    tick();
  }, 120);
}

/** 배경 음악이 모두 지나가는 마디 (판 영상에 소리를 담을 때) */
export const musicOut = (): AudioNode | null => bus;

/** 미리 듣기·검사용: 곡 하나를 dest에 seconds초 동안 미리 놓음 (OfflineAudioContext로 소리 파일을 뽑을 때) */
export function scheduleSong(c: BaseAudioContext, dest: AudioNode, track: Track, seconds: number): void {
  const out = c.createGain();
  out.gain.value = BASE_GAIN;
  out.connect(dest);
  const p: Playing = { track, out, next: 0.05, step: 0 };
  const eighth = 60 / SONGS[track].bpm / 2;
  while (p.next < seconds) {
    scheduleStep(c as AudioContext, p, p.next, eighth);
    p.next += eighth;
    p.step++;
  }
}
