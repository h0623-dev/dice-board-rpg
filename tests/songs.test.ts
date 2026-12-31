import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/rules';
import { SONGS, barAt, barsOf, fieldSong, lengthOf, midi, triad, under, type Track } from '../src/game/songs';

const all = Object.entries(SONGS) as [Track, (typeof SONGS)[Track]][];
const seconds = (t: Track) => (lengthOf(SONGS[t]) * SONGS[t].beats * 30) / SONGS[t].bpm;

describe('배경 음악 악보', () => {
  it('모든 마디의 길이가 맞고, 악기 배치가 있는 토막만 가리킴', () => {
    for (const [, s] of all) {
      for (const p of s.form) {
        expect(barsOf(s, p.play).length).toBeGreaterThan(0);
        if (p.arp) expect(p.arp).toMatch(new RegExp(`^[0-3-]{${s.beats}}$`));
      }
      // 적어 둔 토막은 모두 쓰임
      expect(new Set(s.form.map((p) => p.play))).toEqual(new Set(Object.keys(s.score)));
    }
  });

  it('판 위 곡은 한 바퀴가 1분 20초를 넘어 금방 되풀이되지 않음', () => {
    for (const t of ['march', 'garden', 'gate', 'arena', 'title'] as const) expect(seconds(t)).toBeGreaterThan(80);
    expect(seconds('battle')).toBeGreaterThan(50);
  });

  it('센박의 가락이 화음 음보다 반음 높아 거칠게 부딪치는 곳이 없음', () => {
    const bad: string[] = [];
    for (const [name, s] of all)
      for (const [play, [chords]] of Object.entries(s.score))
        barsOf(s, play).forEach((b, i) => {
          const pcs = triad(chords.split(' ')[i]);
          for (const n of b.notes) {
            if (n.at % (s.beats === 8 ? 4 : 3) !== 0 || pcs.includes(n.m % 12)) continue;
            if (pcs.some((c) => (n.m - c + 144) % 12 === 1)) bad.push(`${name} ${play} ${i + 1}마디 ${n.at}`);
          }
        });
    expect(bad).toEqual([]);
  });

  it('가락과 화음이 악기가 낼 만한 높이에 있음', () => {
    for (const [, s] of all)
      for (const p of s.form)
        for (const b of barsOf(s, p.play)) {
          for (const m of b.chord) expect(m).toBeGreaterThanOrEqual(48), expect(m).toBeLessThanOrEqual(69);
          for (const n of b.notes) {
            const m = n.m + (p.shift ?? 0);
            expect(m).toBeGreaterThanOrEqual(60);
            expect(m).toBeLessThanOrEqual(91);
          }
        }
  });

  it('기본 맵마다 곡이 정해져 있고 네 곡이 모두 쓰임. 직접 만든 맵은 바탕 맵의 곡', () => {
    const used = new Set(MAPS.map((m) => fieldSong(m.id)));
    expect(used.size).toBe(4);
    expect(fieldSong(`my.crimson-arena.x`)).toBe('arena');
  });

  it('곡을 이어 읽음', () => {
    const s = SONGS.march;
    expect(barAt(s, 0)).toMatchObject({ first: true, last: false });
    expect(barAt(s, 7).last).toBe(true);
    expect(barAt(s, 8).part).toBe(s.form[1]);
    expect(barAt(s, lengthOf(s)).bar).toBe(barAt(s, 0).bar);
    expect(midi('A4')).toBe(69);
    // 가락 밑으로 어울리는 음
    expect(under(midi('G5'), [60, 64, 67])).toBe(midi('E5'));
  });
});
