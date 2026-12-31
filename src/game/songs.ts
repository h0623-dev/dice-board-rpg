/**
 * 배경 음악 악보 [제안 2026-12-31]. 모두 이 게임용으로 새로 지은 곡 (원작 음악은 옮기지 않음).
 * 연주는 music.ts. 여기는 순수한 글자 악보라 시험으로 박자와 어울림을 확인함 (tests/songs.test.ts).
 *
 * 가락 적는 법: 「음이름[:길이]」을 띄어 쓰고 마디는 | 로 나눔. 길이는 8분음표 수(기본 1), 쉼은 -.
 * 화음은 마디마다 하나 (Em = 마 단조, G = 사 장조).
 */
export type Track = 'title' | 'story' | 'march' | 'garden' | 'gate' | 'arena' | 'battle' | 'victory' | 'defeat';

export type Voice = 'flute' | 'pluck' | 'horn' | 'reed' | 'bell';
export type Bass = 'long' | 'walk' | 'drive' | 'waltz';
export type Kit = 'march' | 'soft' | 'hand' | 'arena' | 'war';

/** 한 토막(보통 여덟 마디)을 어떤 악기들로 연주할지 */
export interface Part {
  play: string;
  lead?: Voice;
  /** 가락을 한 옥타브 올림 (12) 또는 내림 (-12) */
  shift?: 12 | -12;
  /** 긴 음에 화음을 맞춰 따라오는 두 번째 악기 */
  with?: Voice;
  /** 현악 바탕의 크기 (0이면 없음) */
  pad: number;
  /** 뜯는 반주: 화음의 몇째 음인지 8분음표마다. 3 = 첫째 음을 한 옥타브 위로, - = 쉼 */
  arp?: string;
  bass?: Bass;
  drums?: Kit;
}

export interface Song {
  /** 화면에는 나오지 않는 곡 이름 */
  name: string;
  bpm: number;
  /** 한 마디의 8분음표 수 */
  beats: 8 | 6;
  /** 토막 이름 → 화음과 가락 */
  score: Readonly<Record<string, readonly [chords: string, melody: string]>>;
  form: readonly Part[];
  /** 곡마다 크기를 맞추는 값 */
  gain: number;
  /** 한 번만 연주하고 처음 화면 곡으로 넘어감 (판이 끝날 때의 짧은 가락) */
  once?: boolean;
}

export const SONGS: Readonly<Record<Track, Song>> = {
  title: {
    name: '등불의 노래',
    bpm: 84,
    beats: 8,
    gain: 1,
    score: {
      A: [
        'Dm C G Dm F C Am Dm',
        'A4:2 D5:2 C5 A4 G4:2 | G4 A4 C5:2 E5:3 D5 | D5:3 B4 G4:2 A4:2 | F4:2 E4 D4:5 | C5:2 F5:2 E5 D5 C5:2 | E5:3 D5 C5:2 G4:2 | A4:2 C5 B4 A4:2 E4:2 | D4:6 -:2',
      ],
      B: [
        'F C G Dm Bb C Am A',
        'A5:3 G5 F5:2 C5:2 | E5:4 G5:4 | D5:3 B4 G5:4 | F5:2 E5 D5:5 | D5:2 F5:2 Bb5:4 | A5 G5 E5:2 G5:4 | C6:3 B5 A5:4 | E5:4 C#5:4',
      ],
      C: [
        'Dm C Dm C Bb F C Dm',
        'D5:2 F5:2 A5:4 | G5:6 E5:2 | F5:4 D5:4 | E5:8 | F5:2 D5:2 Bb4:4 | C5:2 F5:2 A5:4 | G5:4 E5:4 | D5:8',
      ],
    },
    form: [
      { play: 'A', lead: 'flute', shift: 12, pad: 0.7, arp: '02120212', bass: 'long' },
      { play: 'B', lead: 'flute', with: 'reed', pad: 1, arp: '02120212', bass: 'long' },
      { play: 'A', lead: 'pluck', shift: 12, pad: 0.8, arp: '0-1-2-1-', bass: 'long' },
      { play: 'C', lead: 'bell', pad: 0.9, arp: '0-2-3-2-' },
      { play: 'B', lead: 'horn', with: 'flute', pad: 1, arp: '02120212', bass: 'long', drums: 'soft' },
      { play: 'A', lead: 'reed', with: 'flute', pad: 0.8, arp: '02120212', bass: 'long' },
    ],
  },
  // 이야기와 프롤로그: 처음 화면 곡의 가락을 아주 조용하게
  story: {
    name: '등불 곁에서',
    bpm: 72,
    beats: 8,
    gain: 1.1,
    score: {
      A: [
        'Dm Bb F C Dm Bb Gm A',
        'A4:4 D5:4 | F5:6 D5:2 | C5:4 A4:4 | G4:8 | A4:4 D5:4 | F5:4 G5:2 F5:2 | D5:4 Bb4:4 | A4:8',
      ],
      B: [
        'F C Dm Am Bb F Gm A',
        'C5:4 F5:4 | E5:6 C5:2 | D5:4 A4:4 | C5:6 E5:2 | D5:4 F5:4 | A5:4 F5:4 | G5:4 D5:4 | E5:4 C#5:4',
      ],
    },
    form: [
      { play: 'A', pad: 0.9, arp: '0-1-2-3-' },
      { play: 'A', lead: 'reed', pad: 0.9, arp: '0-1-2-3-', bass: 'long' },
      { play: 'B', lead: 'flute', pad: 1, arp: '0-2-1-2-', bass: 'long' },
      { play: 'A', lead: 'bell', pad: 0.8, arp: '0---2---' },
    ],
  },
  // 국경 숲, 대행군: 가벼운 행진
  march: {
    name: '행군',
    bpm: 108,
    beats: 8,
    gain: 1,
    score: {
      A: [
        'G F C G Em C D G',
        'D5 D5 G5:2 F5 E5 D5:2 | C5:2 A4 C5 F5:4 | E5 D5 C5:2 G4:2 C5:2 | B4:2 D5:2 G4:4 | E5:2 G5:2 E5 D5 B4:2 | C5:2 E5:2 G5:2 E5:2 | A4:2 D5:2 F#5:2 E5:2 | D5 B4 G4:6',
      ],
      B: [
        'Em D C G Am Em F D',
        'B4 E5 G5:2 F#5 E5 D5 E5 | F#5:3 E5 D5:2 A4:2 | G4 C5 E5:2 D5 C5 B4 C5 | D5:6 -:2 | C5 E5 A5:2 G5 E5 D5 C5 | B4:3 D5 G5:4 | A5:2 G5 F5 E5 F5 G5 A5 | F#5:2 E5:2 D5:4',
      ],
      C: [
        'C G Am Em F C D D',
        'E5:4 G5:4 | D5:6 B4:2 | C5:4 E5:4 | B4:8 | A4:3 C5 F5:4 | E5:6 C5:2 | D5:4 E5:2 F#5:2 | A5:4 -:4',
      ],
    },
    form: [
      { play: 'A', lead: 'pluck', shift: 12, pad: 0.6, arp: '0-120-12', bass: 'walk', drums: 'march' },
      { play: 'A', lead: 'flute', with: 'pluck', pad: 0.8, arp: '0-120-12', bass: 'walk', drums: 'march' },
      { play: 'B', lead: 'horn', with: 'flute', pad: 0.9, arp: '01210121', bass: 'walk', drums: 'march' },
      { play: 'C', lead: 'flute', pad: 1, arp: '0-2-3-2-', bass: 'long' },
      { play: 'A', lead: 'reed', with: 'pluck', pad: 0.7, arp: '0-120-12', bass: 'walk', drums: 'soft' },
      { play: 'B', lead: 'horn', with: 'reed', pad: 1, arp: '01210121', bass: 'walk', drums: 'march' },
    ],
  },
  // 거울 정원, 세 봉화: 세 박씩 흔들리는 맑은 곡
  garden: {
    name: '물 위의 정원',
    bpm: 104,
    beats: 6,
    gain: 1.05,
    score: {
      A: [
        'D G D A Bm G Em A',
        'F#5:2 E5 D5:2 A4 | B4:2 D5 G5:3 | F#5:2 G5 A5:2 F#5 | E5:5 - | D5:2 F#5 B5:2 A5 | G5:2 F#5 E5:2 D5 | E5:2 F#5 G5 F#5 E5 | C#5:3 E5:3',
      ],
      B: [
        'G A F#m Bm G A D D',
        'B5:3 A5 G5 D5 | C#5:2 E5 A5:3 | A5:2 G5 F#5:2 C#5 | D5:5 - | B4 D5 G5 B5:2 A5 | A5:2 G5 E5:3 | F#5:2 E5 D5:3 | D5:5 -',
      ],
      C: [
        'Em A D Bm Em G A A',
        'G5:6 | E5:4 C#5:2 | F#5:6 | D5:4 B4:2 | E5:3 G5:3 | B5:4 A5:2 | A5:6 | -:6',
      ],
    },
    form: [
      { play: 'A', lead: 'flute', pad: 0.6, arp: '012321', bass: 'waltz' },
      { play: 'A', lead: 'pluck', with: 'flute', pad: 0.8, arp: '012321', bass: 'waltz', drums: 'hand' },
      { play: 'B', lead: 'flute', with: 'reed', pad: 1, arp: '012321', bass: 'waltz', drums: 'hand' },
      { play: 'C', lead: 'bell', pad: 0.9, arp: '0-2-3-' },
      { play: 'A', lead: 'reed', with: 'bell', pad: 0.8, arp: '012321', bass: 'waltz', drums: 'hand' },
      { play: 'B', lead: 'horn', with: 'flute', pad: 1, arp: '012321', bass: 'waltz', drums: 'hand' },
      { play: 'C', lead: 'flute', pad: 0.8, arp: '0-2-3-', bass: 'long' },
    ],
  },
  // 성문 회랑, 나선 요새: 돌벽 사이의 조심스러운 걸음
  gate: {
    name: '돌벽 사이로',
    bpm: 94,
    beats: 8,
    gain: 1.05,
    score: {
      A: [
        'Am G Am Em F G Am E',
        'A4:3 B4 C5:2 B4 A4 | B4:2 G4:2 D5:4 | C5:3 D5 E5:2 D5 C5 | B4:6 E4:2 | A4:2 C5:2 F5:3 E5 | D5:2 B4:2 G4:2 B4:2 | C5 B4 A4:2 E5:4 | G#4:4 B4:4',
      ],
      B: [
        'Dm Am E Am Dm F E E',
        'F5:3 E5 D5:2 A4:2 | E5:4 C5:4 | D5:2 C5 B4:3 G#4:2 | A4:6 -:2 | A5:3 G5 F5:2 D5:2 | C5:2 F5:2 A5:4 | G#5:3 F5 E5:2 D5:2 | B4:4 E5:4',
      ],
      C: [
        'Am F C G Am F E E',
        'E5:8 | C5:4 A4:4 | G4:4 E5:4 | D5:8 | C5:4 E5:4 | A5:6 F5:2 | E5:8 | -:8',
      ],
    },
    form: [
      { play: 'A', lead: 'reed', pad: 0.7, arp: '0-2-1-2-', bass: 'long', drums: 'soft' },
      { play: 'B', lead: 'reed', with: 'flute', pad: 0.9, arp: '0-2-1-2-', bass: 'walk', drums: 'soft' },
      { play: 'A', lead: 'pluck', shift: 12, with: 'bell', pad: 0.8, arp: '02120212', bass: 'walk', drums: 'hand' },
      { play: 'C', lead: 'flute', pad: 1, arp: '0---2-3-', bass: 'long' },
      { play: 'B', lead: 'horn', with: 'reed', pad: 1, arp: '02120212', bass: 'walk', drums: 'soft' },
    ],
  },
  // 진홍 투기장: 모래밭의 북과 나팔
  arena: {
    name: '붉은 모래',
    bpm: 118,
    beats: 8,
    gain: 0.95,
    score: {
      A: [
        'Dm Bb C Dm Dm Gm A Dm',
        'A4:2 D4 F4 A4:2 G4 F4 | D4:2 F4:2 Bb4:4 | G4:2 E4 G4 C5:2 Bb4 G4 | A4:6 -:2 | D5:2 C5 A4 F4:2 G4 A4 | Bb4:3 A4 G4:4 | C#5:2 A4:2 E4:2 G4:2 | F4 E4 D4:6',
      ],
      B: [
        'F C Gm Dm Bb F Gm A',
        'C5:3 A4 F4:2 A4 C5 | E5:3 D5 C5:4 | D5:3 Bb4 G4:2 Bb4 D5 | F5:3 E5 D5:4 | D5 Bb4 D5 F5 D5:2 Bb4:2 | C5:2 A4:2 F4:4 | G4 A4 Bb4:2 D5:2 Bb4:2 | A4:4 C#5:2 E5:2',
      ],
      C: [
        'Dm Dm Bb Bb Gm Gm A A',
        '-:4 A4 D5 F5:2 | E5:4 D5:4 | -:4 D5 F5 Bb5:2 | A5:4 F5:4 | G5:6 F5:2 | D5:8 | E5:4 C#5:4 | A4:8',
      ],
    },
    form: [
      { play: 'A', lead: 'horn', pad: 0.6, arp: '0-120-12', bass: 'drive', drums: 'arena' },
      { play: 'B', lead: 'horn', with: 'reed', pad: 0.9, arp: '01210121', bass: 'walk', drums: 'arena' },
      { play: 'A', lead: 'pluck', shift: 12, with: 'horn', pad: 0.7, arp: '0-120-12', bass: 'drive', drums: 'arena' },
      { play: 'C', lead: 'flute', pad: 1, arp: '0-2-1-2-', bass: 'long', drums: 'soft' },
      { play: 'B', lead: 'reed', with: 'flute', pad: 0.9, arp: '01210121', bass: 'walk', drums: 'arena' },
      { play: 'A', lead: 'horn', with: 'flute', pad: 0.9, arp: '01210121', bass: 'drive', drums: 'arena' },
    ],
  },
  battle: {
    name: '격돌',
    bpm: 132,
    beats: 8,
    gain: 0.95,
    score: {
      A: [
        'Em C D B Em G Am B',
        'E4:2 G4 B4 E5:3 D5 | C5:2 B4 A4 G4:4 | A4:2 B4 C5 D5:2 F#5:2 | D#5:2 B4:2 F#4:2 B4:2 | G4:2 B4 E5 G5:3 F#5 | D5:2 B4 D5 G5:4 | E5:2 C5 A4 C5:2 E5:2 | D#5:4 F#5:4',
      ],
      B: [
        'C D Em Em C D B B',
        'G5:3 E5 C5:2 E5 G5 | A5:3 F#5 D5:4 | B5:2 G5:2 E5:2 G5:2 | F#5 E5 B4:6 | E5 D5 C5:2 G4:2 C5:2 | D5 E5 F#5:2 A5:4 | F#5:3 E5 D#5:4 | B4:2 D#5:2 F#5:2 B5:2',
      ],
    },
    form: [
      { play: 'A', lead: 'horn', pad: 0.8, arp: '01210121', bass: 'drive', drums: 'war' },
      { play: 'B', lead: 'horn', with: 'reed', pad: 1, arp: '01210121', bass: 'drive', drums: 'war' },
      { play: 'A', lead: 'reed', with: 'horn', pad: 0.9, arp: '03230323', bass: 'drive', drums: 'war' },
      { play: 'B', lead: 'horn', with: 'flute', pad: 1, arp: '03230323', bass: 'drive', drums: 'war' },
    ],
  },
  // 판 끝 [제안 2026-12-17]: 이기면 밝은 나팔 가락, 지면 느린 피리 가락 (한 번만, 그 뒤 처음 화면 곡)
  victory: {
    name: '승리',
    bpm: 100,
    beats: 8,
    gain: 1,
    score: { A: ['D G A D', 'A4 D5 F#5:2 A5:4 | G5:2 F#5 E5 D5:2 B4:2 | C#5:2 E5:2 A5:2 G5:2 | F#5:8'] },
    form: [{ play: 'A', lead: 'horn', with: 'flute', pad: 1, arp: '01210121', bass: 'long', drums: 'march' }],
    once: true,
  },
  defeat: {
    name: '아쉬움',
    bpm: 70,
    beats: 8,
    gain: 1,
    score: { A: ['Dm Bb Gm A', 'A4:3 G4 F4:4 | F4:2 G4:2 D4:4 | Bb4:3 A4 G4:4 | E4:2 C#4:2 A4:4'] },
    form: [{ play: 'A', lead: 'flute', shift: 12, pad: 0.9, arp: '0-1-2-1-', bass: 'long' }],
    once: true,
  },
};

const FIELD: Readonly<Record<string, Track>> = {
  'ring-woods': 'march',
  'grand-march': 'march',
  'gate-corridor': 'gate',
  'spiral-fort': 'gate',
  'crimson-arena': 'arena',
  'mirror-garden': 'garden',
  'three-beacons': 'garden',
};

/** 맵에 어울리는 곡. 직접 만든 맵은 이름에 따라 늘 같은 곡 */
export function fieldSong(mapId: string): Track {
  const all: Track[] = ['march', 'garden', 'gate', 'arena'];
  return FIELD[mapId] ?? all[[...mapId].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % all.length];
}

const PITCH: Readonly<Record<string, number>> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

/** 음 하나: 마디 안 자리(8분음표), 높이(MIDI), 길이(8분음표 수) */
export interface Note {
  at: number;
  m: number;
  len: number;
}

export interface Bar {
  /** 화음 세 음 (앞 화음에서 손이 가장 적게 움직이는 자리로 벌림) */
  chord: readonly [number, number, number];
  root: number;
  notes: readonly Note[];
}

export function midi(name: string): number {
  const [, p, o] = /^([A-G][#b]?)(\d)$/.exec(name) ?? [];
  if (p === undefined || PITCH[p] === undefined) throw new Error(`모르는 음: ${name}`);
  return PITCH[p] + (Number(o) + 1) * 12;
}

/** 화음 이름 → 세 음의 높이 이름 (0~11), 첫째가 밑음 */
export function triad(name: string): [number, number, number] {
  const [, p, minor] = /^([A-G][#b]?)(m?)$/.exec(name) ?? [];
  if (p === undefined || PITCH[p] === undefined) throw new Error(`모르는 화음: ${name}`);
  const r = PITCH[p];
  return [r, (r + (minor ? 3 : 4)) % 12, (r + 7) % 12];
}

/** 세 음을 50~65 사이에 벌림. 앞 화음과 가장 가까운 자리바꿈을 고름 */
function voice(pcs: readonly [number, number, number], before: readonly number[] | null): [number, number, number] {
  let best: [number, number, number] = [0, 0, 0];
  let score = Infinity;
  for (let turn = 0; turn < 3; turn++) {
    for (const base of [48, 60]) {
      const v: number[] = [];
      for (let i = 0; i < 3; i++) {
        let m = base + pcs[(turn + i) % 3];
        while (i > 0 && m <= v[i - 1]) m += 12;
        v.push(m);
      }
      const out = v.reduce((n, m) => n + Math.max(0, 50 - m) * 4 + Math.max(0, m - 65) * 4, 0);
      const move = before ? v.reduce((n, m, i) => n + Math.abs(m - before[i]), 0) : Math.abs(v[1] - 57);
      if (out + move < score) [score, best] = [out + move, v as [number, number, number]];
    }
  }
  return best;
}

const cache = new Map<string, Bar[]>();

/** 토막 하나를 마디로 풀어 놓음 */
export function barsOf(song: Song, play: string): Bar[] {
  const key = `${song.name}/${play}`;
  const known = cache.get(key);
  if (known) return known;
  const [chords, melody] = song.score[play];
  const lines = melody.split('|');
  let before: readonly number[] | null = null;
  const bars = chords.split(' ').map((name, i): Bar => {
    const pcs = triad(name);
    const chord = voice(pcs, before);
    before = chord;
    const notes: Note[] = [];
    let at = 0;
    for (const token of (lines[i] ?? '').trim().split(/\s+/)) {
      const [n, len = '1'] = token.split(':');
      if (n && n !== '-') notes.push({ at, m: midi(n), len: Number(len) });
      at += Number(len);
    }
    if (at !== song.beats) throw new Error(`${key} ${i + 1}마디의 길이가 ${at}`);
    return { chord, root: pcs[0], notes };
  });
  if (lines.length !== bars.length) throw new Error(`${key}: 화음 ${bars.length}마디, 가락 ${lines.length}마디`);
  cache.set(key, bars);
  return bars;
}

/** 곡 한 바퀴의 마디 수 */
export function lengthOf(song: Song): number {
  return song.form.reduce((n, p) => n + barsOf(song, p.play).length, 0);
}

/** 곡의 몇째 마디인지 → 그 마디의 악보와 악기 배치. last = 토막의 마지막 마디 (북이 넘어가는 자리) */
export function barAt(song: Song, index: number): { bar: Bar; part: Part; first: boolean; last: boolean } {
  let i = index % lengthOf(song);
  for (const part of song.form) {
    const bars = barsOf(song, part.play);
    if (i < bars.length) return { bar: bars[i], part, first: i === 0, last: i === bars.length - 1 };
    i -= bars.length;
  }
  throw new Error('빈 곡');
}

/** 가락에 맞춰 따라오는 음: 가락보다 단3도 넘게 낮은, 가장 가까운 화음 음 */
export function under(m: number, chord: readonly number[]): number {
  for (let n = m - 3; n > m - 15; n--) if (chord.some((c) => (c - n) % 12 === 0)) return n;
  return m - 12;
}
