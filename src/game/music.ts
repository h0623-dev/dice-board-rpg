import type { Game } from 'phaser';
import { ALWAYS_ON } from './lens';
import { SONGS, barAt, under, type Bar, type Part, type Song, type Track, type Voice } from './songs';

/**
 * 배경 음악 [제안 2026-12-17, 2026-12-31 다시 지음]: 녹음 파일 없이 Web Audio로 그 자리에서 연주 (받을 파일 없음).
 * 악보는 songs.ts (맵 분위기마다 다른 곡), 여기는 악기와 연주자.
 *  - 류트와 하프는 줄이 떨리는 것을 계산한 소리, 피리·나팔·겹리드·종·현·북은 파형을 겹쳐 만듦
 *  - 악기마다 좌우 자리와 울림이 다르고, 사람이 치듯 때와 세기가 조금씩 다름
 *  - 곡이 바뀌면 겹쳐 바뀌고, 돌아오면 아까 멈춘 대목부터 이어 감 (전투가 잦아도 앞부분만 되풀이되지 않게)
 *  - 누군가 도착이 가까우면(막판) 현이 떨리고 북이 잦아짐
 * 크기는 끔·작게·보통 (이 기기에 저장, 기본 작게).
 */
export type { Track };

const KEY = 'dice-music';
export const MUSIC_VOLUMES = [
  { name: '끔', gain: 0 },
  { name: '작게', gain: 0.5 },
  { name: '보통', gain: 1 },
] as const;
const BASE_GAIN = 0.22;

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

type Seat = 'pluck' | 'lead' | 'with' | 'pad' | 'bass' | 'drum' | 'bell';
/** 악기 자리: 좌우(-1~1)와 울림에 보내는 양 */
const SEATS: Readonly<Record<Seat, readonly [pan: number, wet: number]>> = {
  pluck: [-0.38, 0.3],
  lead: [0.1, 0.42],
  with: [0.36, 0.42],
  pad: [0, 0.5],
  bass: [0, 0.06],
  drum: [0.05, 0.18],
  bell: [0.45, 0.6],
};

/** 지금 울리는 곡 */
interface Playing {
  track: Track;
  /** 곡 전체의 크기 (바뀔 때 겹쳐 줄이고 키움) */
  out: GainNode;
  send: GainNode;
  seat: Readonly<Record<Seat, AudioNode>>;
  /** 다음에 놓을 8분음표 시각·번호 */
  next: number;
  step: number;
}
let playing: Playing | null = null;
let wanted: Track | null = null;
/** 막판인지 (판 화면이 알려 줌) */
let heat = false;
/** 곡마다 아까 멈춘 대목 (8분음표 번호) */
const left = new Map<Track, number>();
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

/** 줄 하나가 떨리는 소리를 계산해 둔 것 (낮은·가운데·높은 줄) */
let strings: { c: BaseAudioContext; list: { f: number; buf: AudioBuffer }[] } | null = null;
function stringOf(c: BaseAudioContext, f: number): { f: number; buf: AudioBuffer } {
  if (strings?.c !== c) {
    strings = {
      c,
      list: [130.8, 261.6, 523.3].map((want) => {
        const n = Math.round(c.sampleRate / want);
        const len = Math.floor(c.sampleRate * 1.9);
        const buf = c.createBuffer(1, len, c.sampleRate);
        const d = buf.getChannelData(0);
        // 뜯는 순간: 고르지 않은 줄 모양 (너무 날카롭지 않게 한 번 다듬음)
        const ring = Float32Array.from({ length: n }, () => Math.random() * 2 - 1);
        for (let k = n - 1; k > 0; k--) ring[k] = ring[k] * 0.55 + ring[k - 1] * 0.45;
        // 줄 가운데에서 조금 비켜 뜯은 듯한 빛깔
        const nut = Math.max(1, Math.round(n * 0.18));
        const plucked = ring.map((v, k) => (v - ring[(k + nut) % n]) * 0.6);
        const keep = want < 200 ? 0.997 : want < 400 ? 0.9955 : 0.991;
        for (let i = 0, k = 0; i < len; i++) {
          const next = (k + 1) % n;
          d[i] = plucked[k];
          plucked[k] = keep * (plucked[k] * 0.5 + plucked[next] * 0.5);
          k = next;
        }
        let top = 0;
        for (const v of d) top = Math.max(top, Math.abs(v));
        for (let i = 0; i < len; i++) d[i] *= 0.9 / top;
        return { f: c.sampleRate / (n + 0.5), buf };
      }),
    };
  }
  return strings.list.reduce((a, b) => (Math.abs(Math.log(b.f / f)) < Math.abs(Math.log(a.f / f)) ? b : a));
}

/** 류트·하프 */
function pluck(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  const s = stringOf(c, hz(m));
  const src = c.createBufferSource();
  src.buffer = s.buf;
  src.playbackRate.value = hz(m) / s.f;
  const g = c.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.setTargetAtTime(0.0001, t + Math.max(0.35, dur), 0.22);
  src.connect(g).connect(dest);
  src.start(t);
  src.stop(t + Math.max(0.35, dur) + 1.2);
}

/** 숨결 섞인 피리 */
function flute(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  const f = hz(m);
  const g = env(c, dest, t, 0.055, Math.max(0, dur - 0.12), 0.22, peak);
  const o = osc(c, 'sine', f, t, t + dur + 0.3, g);
  const second = osc(c, 'triangle', f * 2, t, t + dur + 0.3, env(c, g, t, 0.05, dur, 0.2, 0.13));
  const vib = c.createOscillator();
  vib.frequency.value = 5.1;
  const depth = c.createGain();
  depth.gain.setValueAtTime(0, t);
  depth.gain.setValueAtTime(0, t + 0.18);
  depth.gain.linearRampToValueAtTime(f * 0.007, t + 0.18 + Math.min(0.5, dur));
  vib.connect(depth);
  depth.connect(o.frequency);
  depth.connect(second.frequency);
  vib.start(t);
  vib.stop(t + dur + 0.35);
  // 부는 순간의 바람 소리
  const air = c.createBufferSource();
  air.buffer = noiseBuffer(c);
  air.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = Math.min(6000, f * 2.2);
  bp.Q.value = 1.4;
  const breath = c.createGain();
  breath.gain.setValueAtTime(0.0001, t);
  breath.gain.exponentialRampToValueAtTime(peak * 0.5, t + 0.03);
  breath.gain.exponentialRampToValueAtTime(peak * 0.1, t + 0.16);
  breath.gain.setTargetAtTime(0.0001, t + dur, 0.05);
  air.connect(bp).connect(breath).connect(dest);
  air.start(t, Math.random() * 0.2);
  air.stop(t + dur + 0.3);
}

/** 겹리드 (오보에처럼 콧소리 나는 소리) */
let reedWave: { c: BaseAudioContext; wave: PeriodicWave } | null = null;
function reed(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  if (reedWave?.c !== c) {
    const amp = [0, 0.55, 0.85, 1, 0.5, 0.42, 0.3, 0.16, 0.12, 0.08, 0.05];
    reedWave = { c, wave: c.createPeriodicWave(new Float32Array(amp.length), Float32Array.from(amp)) };
  }
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2600;
  lp.connect(dest);
  const o = c.createOscillator();
  o.setPeriodicWave(reedWave.wave);
  o.frequency.setValueAtTime(hz(m) * 0.985, t);
  o.frequency.linearRampToValueAtTime(hz(m), t + 0.05);
  o.connect(env(c, lp, t, 0.045, Math.max(0, dur - 0.1), 0.14, peak));
  const vib = c.createOscillator();
  vib.frequency.value = 5.6;
  const depth = c.createGain();
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(hz(m) * 0.006, t + Math.min(0.5, dur));
  vib.connect(depth).connect(o.frequency);
  for (const x of [o, vib]) {
    x.start(t);
    x.stop(t + dur + 0.25);
  }
}

/** 짧고 굵은 나팔 */
function horn(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(450, t);
  lp.frequency.linearRampToValueAtTime(2100, t + 0.07);
  lp.frequency.linearRampToValueAtTime(1200, t + Math.max(0.12, dur));
  lp.connect(dest);
  const g = env(c, lp, t, 0.035, Math.max(0, dur - 0.09), 0.16, peak);
  osc(c, 'sawtooth', hz(m), t, t + dur + 0.2, g, -6);
  osc(c, 'sawtooth', hz(m), t, t + dur + 0.2, g, 6);
  osc(c, 'triangle', hz(m - 12), t, t + dur + 0.2, env(c, g, t, 0.05, dur, 0.15, 0.5));
}

/** 작은 종 */
function bell(c: AudioContext, dest: AudioNode, m: number, t: number, _dur: number, peak: number): void {
  ([[1, 1, 1.5], [2.76, 0.32, 0.7], [5.4, 0.12, 0.3]] as const).forEach(([mul, amp, ring]) => osc(c, 'sine', hz(m + 12) * mul, t, t + ring, env(c, dest, t, 0.003, 0, ring, peak * amp)));
}

/** 저음. 휴대폰 스피커는 300Hz 아래를 거의 내지 못하므로 밑음은 덜고 배음을 넉넉히 섞음 */
function bassNote(c: AudioContext, dest: AudioNode, m: number, t: number, dur: number, peak: number): void {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(2400, t);
  lp.frequency.exponentialRampToValueAtTime(850, t + 0.2);
  lp.connect(dest);
  const g = env(c, lp, t, 0.008, Math.max(0, dur * 0.55), dur * 0.5, peak);
  osc(c, 'triangle', hz(m), t, t + dur + 0.1, env(c, g, t, 0.008, dur, 0.1, 0.62));
  osc(c, 'sawtooth', hz(m), t, t + dur + 0.1, env(c, g, t, 0.006, dur * 0.5, 0.3, 0.5));
}

/** 화음을 길게 까는 현. 막판이면 활을 떨며 켬 */
function pad(c: AudioContext, dest: AudioNode, chord: readonly number[], t: number, dur: number, peak: number, shiver: number): void {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(700, t);
  lp.frequency.linearRampToValueAtTime(1250, t + dur * 0.5);
  lp.frequency.linearRampToValueAtTime(750, t + dur);
  let into: AudioNode = lp;
  if (shiver > 0) {
    const shake = c.createGain();
    shake.gain.value = 0.7;
    const lfo = c.createOscillator();
    lfo.type = 'triangle';
    lfo.frequency.value = shiver;
    const depth = c.createGain();
    depth.gain.value = 0.45;
    lfo.connect(depth).connect(shake.gain);
    lfo.start(t);
    lfo.stop(t + dur + 0.6);
    shake.connect(lp);
    into = shake;
  }
  lp.connect(dest);
  // 다음 화음과 조금 겹치게 끝을 끎
  const g = env(c, into, t, Math.min(0.45, dur / 4), dur * 0.62, dur * 0.38 + 0.3, peak);
  chord.forEach((m, i) => {
    osc(c, 'sawtooth', hz(m + 12), t, t + dur + 0.4, g, -9 + i * 2);
    osc(c, 'sawtooth', hz(m + 12), t, t + dur + 0.4, g, 8 - i);
  });
}

type Hit = 'low' | 'frame' | 'tick' | 'shake';
function drum(c: AudioContext, dest: AudioNode, t: number, kind: Hit, peak: number): void {
  const body = (from: number, to: number, slide: number, ring: number, amp: number, type: OscillatorType = 'sine') => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + slide);
    o.connect(env(c, dest, t, 0.002, 0, ring, peak * amp));
    o.start(t);
    o.stop(t + ring + 0.08);
  };
  if (kind === 'low') {
    body(150, 52, 0.2, 0.34, 0.8);
    body(420, 190, 0.05, 0.09, 0.75, 'triangle');
  }
  if (kind === 'frame') body(520, 330, 0.07, 0.13, 0.8, 'triangle');
  const [f, q, ring, amp] = { low: [900, 0.8, 0.06, 0.9], frame: [2100, 0.8, 0.1, 1.1], tick: [4600, 2, 0.045, 1.4], shake: [6800, 0.9, 0.08, 1.2] }[kind];
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = f;
  bp.Q.value = q;
  src.connect(bp).connect(env(c, dest, t, kind === 'shake' ? 0.012 : 0.002, 0, ring, peak * amp));
  src.start(t, Math.random() * 0.3, 0.3);
}

/** 북 장단: 8분음표마다의 세기 (0~9). 넘어가는 마디는 fill */
type Beat = Partial<Record<Hit, string>>;
const KITS: Readonly<Record<NonNullable<Part['drums']>, { beat: Beat; fill: Beat }>> = {
  march: { beat: { low: '70006000', frame: '00500051', tick: '02020202', shake: '20102010' }, fill: { low: '70006050', frame: '00502456', tick: '02020202' } },
  soft: { beat: { low: '50000000', frame: '00003000', shake: '20102010' }, fill: { low: '50000030', frame: '00002233', shake: '20102010' } },
  hand: { beat: { low: '500000', frame: '003003', shake: '201201' }, fill: { low: '500300', frame: '003234', shake: '201201' } },
  arena: { beat: { low: '80060070', frame: '00600062', tick: '03030303' }, fill: { low: '80060777', frame: '00604567', tick: '03030303' } },
  war: { beat: { low: '90097000', frame: '00700074', tick: '13131313' }, fill: { low: '90090999', frame: '00705678', tick: '13131313' } },
};
/** 막판에 더해지는 장단 */
const HEAT: Beat = { low: '00300030', tick: '32323232' };

/** 사람이 치듯: 자리마다 늘 같은 만큼씩만 어긋나게 */
const sway = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

const LEAD: Readonly<Record<Voice, readonly [play: typeof pluck, peak: number]>> = {
  flute: [flute, 0.21],
  pluck: [pluck, 0.62],
  horn: [horn, 0.14],
  reed: [reed, 0.16],
  bell: [bell, 0.2],
};

/** 8분음표 하나 놓기 */
function scheduleStep(c: AudioContext, p: Playing, at: number, eighth: number): void {
  const song: Song = SONGS[p.track];
  const pos = p.step % song.beats;
  const index = Math.floor(p.step / song.beats);
  if (song.once && index >= barsIn(song)) return; // 한 번만: 다 치고 나면 조용히 (곧 처음 화면 곡으로)
  const { bar, part, last } = barAt(song, index);
  const hot = heat && !song.once && p.track !== 'title' && p.track !== 'story';
  const t = at + Math.max(0, sway(p.step) * 0.006);
  const touch = 1 + sway(p.step + 0.5) * 0.1;
  const { seat } = p;

  if (pos === 0 && part.pad > 0) pad(c, seat.pad, bar.chord, at, eighth * song.beats, 0.05 * part.pad * (hot ? 1.25 : 1), hot ? 1 / eighth : 0);
  // 뜯는 반주: 센박을 조금 세게
  const n = part.arp?.[pos];
  if (n && n !== '-') pluck(c, seat.pluck, n === '3' ? bar.chord[0] + 12 : bar.chord[Number(n)], t, eighth * 2, (pos % 4 === 0 ? 0.32 : 0.24) * touch);
  low(c, seat.bass, song, part, bar, pos, at, eighth);
  // 북
  const kit = part.drums && KITS[part.drums];
  const beats: Beat[] = kit ? [last ? kit.fill : kit.beat] : [];
  if (hot) beats.push(HEAT);
  for (const b of beats) {
    for (const [kind, line] of Object.entries(b) as [Hit, string][]) {
      const power = Number(line[pos] ?? 0) / 9;
      if (power > 0) drum(c, seat.drum, kind === 'low' ? at : t, kind, power * 0.42 * touch);
    }
  }
  // 토막의 끝: 다음 토막을 여는 짧은 북 굴림
  if (kit && last && pos === song.beats - 1) drum(c, seat.drum, at + eighth / 2, 'frame', 0.24);
  // 가락
  for (const note of bar.notes) {
    if (note.at !== pos || !part.lead) continue;
    const [play, peak] = LEAD[part.lead];
    const dur = eighth * note.len;
    play(c, seat[part.lead === 'bell' ? 'bell' : 'lead'], note.m + (part.shift ?? 0), t, dur, peak * touch);
    if (part.with && note.len >= 2) {
      const [second, soft] = LEAD[part.with];
      second(c, seat[part.with === 'bell' ? 'bell' : 'with'], under(note.m, bar.chord), t + 0.012, dur, soft * 0.7);
    }
  }
}

const barsIn = (song: Song): number => song.form.reduce((n, p) => n + song.score[p.play][0].split(' ').length, 0);

/** 저음 */
function low(c: AudioContext, dest: AudioNode, song: Song, part: Part, bar: Bar, pos: number, t: number, eighth: number): void {
  // 밑음을 38~49 사이에 (휴대폰에서 들리는 가장 낮은 자리)
  const root = 36 + bar.root + (bar.root < 2 ? 12 : 0);
  const fifth = root + 7;
  if (part.bass === 'long' && (pos === 0 || pos === song.beats / 2)) bassNote(c, dest, pos ? fifth : root, t, eighth * song.beats * 0.48, 0.34);
  if (part.bass === 'walk' && pos % 2 === 0) bassNote(c, dest, [root, root, fifth, bar.chord[1] > root + 16 ? bar.chord[1] - 12 : root + 12][pos / 2], t, eighth * 1.8, pos === 0 ? 0.34 : 0.27);
  if (part.bass === 'drive') bassNote(c, dest, pos === 6 ? fifth : pos === 7 ? root + 12 : root, t, eighth * 0.8, pos % 2 === 0 ? 0.33 : 0.22);
  if (part.bass === 'waltz' && (pos === 0 || pos === 3 || pos === 5)) bassNote(c, dest, pos === 0 ? root : fifth, t, eighth * (pos === 0 ? 2.6 : 1.6), pos === 0 ? 0.34 : 0.22);
}

/** 돌로 지은 넓은 방의 울림. 모양은 한 번만 만듦 */
let hall: { c: BaseAudioContext; node: ConvolverNode } | null = null;
function hallOf(c: BaseAudioContext, dest: AudioNode): AudioNode {
  if (hall?.c === c) return hall.node;
  const len = Math.floor(c.sampleRate * 1.7);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let soft = 0;
    for (let i = 0; i < len; i++) {
      // 뒤로 갈수록 높은 소리부터 사라짐
      const k = i / len;
      soft += (Math.random() * 2 - 1 - soft) * (0.75 - 0.6 * k);
      d[i] = soft * Math.pow(1 - k, 2.6) * Math.min(1, i / (c.sampleRate * 0.012));
    }
  }
  const node = c.createConvolver();
  node.buffer = buf;
  const wet = c.createGain();
  wet.gain.value = 0.9;
  node.connect(wet).connect(dest);
  hall = { c, node };
  return node;
}

/** 곡 하나를 연주할 자리를 차림 */
function stage(c: AudioContext, dest: AudioNode, track: Track, start: number, step: number): Playing {
  const out = c.createGain();
  out.connect(dest);
  const send = c.createGain();
  send.connect(hallOf(c, dest));
  // 곡이 바뀔 때 울림도 함께 줄도록 out의 크기를 따라감
  const trim = c.createGain();
  trim.gain.value = SONGS[track].gain;
  trim.connect(out);
  const seat = Object.fromEntries(
    (Object.entries(SEATS) as [Seat, readonly [number, number]][]).map(([name, [x, wet]]) => {
      const g = c.createGain();
      let to: AudioNode = g;
      // 아주 오래된 브라우저에는 좌우 자리를 정하는 것이 없음
      if (typeof c.createStereoPanner === 'function') {
        const pan = c.createStereoPanner();
        pan.pan.value = x;
        g.connect(pan);
        to = pan;
      }
      to.connect(trim);
      const w = c.createGain();
      w.gain.value = wet * SONGS[track].gain;
      to.connect(w).connect(send);
      return [name, g];
    }),
  ) as unknown as Record<Seat, AudioNode>;
  return { track, out, send, seat, next: start, step };
}

/** 이어서 연주할 대목: 네 마디 단위의 처음 */
function phrase(track: Track, step: number): number {
  const unit = SONGS[track].beats * 4;
  return Math.floor(step / unit) * unit;
}

function tick(): void {
  const c = ctx;
  if (!c || !bus) return;
  bus.gain.value = BASE_GAIN * MUSIC_VOLUMES[level].gain;
  if (wanted !== doneOnce) doneOnce = null;
  if (playing && SONGS[playing.track].once && playing.step >= (barsIn(SONGS[playing.track]) + 1) * SONGS[playing.track].beats) doneOnce = playing.track;
  const want = wanted && wanted === doneOnce ? 'title' : wanted;
  const target = level > 0 ? want : null;
  if ((playing?.track ?? null) !== target) {
    if (playing) {
      const { out, send } = playing;
      for (const g of [out, send]) g.gain.setTargetAtTime(0, c.currentTime, 0.3);
      setTimeout(() => [out, send].forEach((g) => g.disconnect()), 2500);
      if (!SONGS[playing.track].once) left.set(playing.track, phrase(playing.track, playing.step));
    }
    playing = null;
    if (target && c.state === 'running') {
      // 한 번짜리 곡은 결과 나팔(효과음)이 끝난 뒤에
      playing = stage(c, bus, target, c.currentTime + (SONGS[target].once ? 2.4 : 0.1), left.get(target) ?? 0);
      for (const g of [playing.out, playing.send]) {
        g.gain.setValueAtTime(0, c.currentTime);
        g.gain.setTargetAtTime(1, c.currentTime, 0.35);
      }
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
  /** 지금 울리는 곡 (없으면 null) */
  get now(): Track | null {
    return playing?.track ?? null;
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
    const field = game.scene.getScene('field') as unknown as ({ sys: { isActive(): boolean; isPaused(): boolean }; bgmMood?: () => Track | null; bgmHeat?: () => boolean } | null);
    const onField = !!field && (field.sys.isActive() || field.sys.isPaused());
    const shown = scenes.filter((s) => s.scene.key !== 'boot' && !ALWAYS_ON.has(s.scene.key));
    const telling = shown.some((s) => s.scene.key === 'story' || s.scene.key === 'prologue');
    wanted = onField && field?.bgmMood ? field.bgmMood() : telling ? 'story' : shown.length ? 'title' : null;
    heat = onField && field?.bgmHeat?.() === true;
    tick();
  }, 120);
}

/** 배경 음악이 모두 지나가는 마디 (판 영상에 소리를 담을 때) */
export const musicOut = (): AudioNode | null => bus;

/** 미리 듣기·검사용: 곡 하나를 뽑음 (게임에서처럼 조금씩 놓아 가며 계산). from = 시작 마디, only = 이 자리의 악기만 */
export async function renderSong(track: Track, seconds: number, o: { from?: number; heat?: boolean; rate?: number; only?: string } = {}): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(seconds * (o.rate ?? 44100)), o.rate ?? 44100);
  const master = c.createGain();
  master.gain.value = BASE_GAIN;
  master.connect(c.destination);
  const as = c as unknown as AudioContext;
  const p = stage(as, master, track, 0.05, (o.from ?? 0) * SONGS[track].beats);
  if (o.only) for (const [name, g] of Object.entries(p.seat)) if (name !== o.only) g.disconnect();
  const eighth = 60 / SONGS[track].bpm / 2;
  const put = (until: number): void => {
    const was = heat;
    heat = o.heat === true;
    for (; p.next < Math.min(until, seconds - 1.5); p.next += eighth, p.step++) scheduleStep(as, p, p.next, eighth);
    heat = was;
  };
  put(2.4);
  for (let t = 2; t < seconds - 0.3; t += 2) {
    void c.suspend(t).then(() => {
      put(t + 2.4);
      void c.resume();
    });
  }
  return c.startRendering();
}
