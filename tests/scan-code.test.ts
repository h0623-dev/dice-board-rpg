import { describe, expect, it } from 'vitest';
import { formationUrl } from '../src/net/formation-code';
import { inviteUrl } from '../src/net/invite';
import { mapUrl } from '../src/net/map-link';
import { scanCode, type ScanCode, type ScanLevel } from '../src/net/scan-code';
import { MAPS, autoFormation, canPaint, myMapId, Rng } from '../src/rules';

const HOME = 'https://h0623-dev.github.io/dice-board-rpg/';
const show = (c: ScanCode) => c.map((r) => r.map((b) => (b ? '#' : '.')).join(''));
const mark = (c: ScanCode) => c.flat().reduce((x, b) => Math.imul(x ^ (b ? 49 : 48), 0x01000193) >>> 0, 0x811c9dc5).toString(36);

// 아래 값은 널리 쓰는 만들기 도구 둘과 한 칸씩 견주어 똑같고, 읽기 도구로도 읽힌 무늬 (2026-12-30)
const ROOM = `
#######..##.....#.####.##.#######
#.....#..###...#.##.......#.....#
#.###.#.###...###.#.##.##.#.###.#
#.###.#.#...#..#.#..#.#...#.###.#
#.###.#.#..#.#######...#..#.###.#
#.....#.#.........#.###...#.....#
#######.#.#.#.#.#.#.#.#.#.#######
........#...#.#.#.#..###.........
#.#####.....###..#..#.##..#####..
.#.#.#.#..##.#..#..##..##.##.##.#
##.#.###.##.#######.#.#.###.#.##.
###.##...###.#..#....#####..####.
.#.##.#.#..#..#.##.##.#..#.###.##
.###....#......#..##.#.#####..###
.##...#.#.#######....##..###...#.
#.#.##....######...#.#.#.##..##..
##.####..#.....#.#....##.#.##...#
#......###.#......###..##.##.##.#
##.#.###......###...#.#.#..##.#..
...###.#.#.##.#.#.######..######.
#####.###...##...##...#.##.###.#.
##..#..#.###..###..###.####..#..#
#.#...####.#.##..##.###...####.#.
#..#.#.#.#..#.#.#.#..###...#.###.
#.##..###...##...##...#.#####...#
........####.##.#.###.###...#.#.#
#######..#...#.####..####.#.#.##.
#.....#.###....#...####.#...#####
#.###.#.#.#......###....######...
#.###.#.#.#.####.#.####.#...#.###
#.###.#.##.###.#.#..#.#.####.##..
#.....#....#...##.#.##......###..
#######.#.##..##.#.#...##..#.#.#.`.trim().split('\n');
const MARKS: Record<ScanLevel, string> = {
  low: 'ls4dl5 rjwhdx 7qxox5 fmx3sb 1b4pgav mkce34 47dvwt zldfqn 13lz0sh 1cfjm8v fud92h rib6z5 2rwr7d oj9ezv 1hk4y0b kbl6t6 pv4ls1 149cf2a d7u865 4615jb',
  mid: 'sgtxfr 19mha93 1759th1 1epm1xg 1ecbt6l 14bpvxc 6d19w5 chvy4x 10cwc95 nol0ub fr9bqr qhwdb3 125vs4f 1ekl8y9 1hbxvfy eqrcyq r5ygd1 1idoqxc 1u9kq9l n01lsx',
};

describe('카메라로 비추는 무늬', () => {
  it('방 주소의 무늬가 다른 도구로 만든 것과 똑같다', () => {
    expect(show(scanCode(inviteUrl(HOME, { roomId: 'ab12cd34', password: '' }))!)).toEqual(ROOM);
  });

  it('크기 1~20, 두 고침 수준의 무늬가 견주어 둔 값과 같다', () => {
    for (const level of ['low', 'mid'] as const) {
      expect(MARKS[level].split(' ').map((_, i) => mark(scanCode('굴려라 a', { version: i + 1, level })!)).join(' ')).toBe(MARKS[level]);
    }
  });

  it('주소가 길면 칸이 많아지고, 너무 길면 만들지 않는다', () => {
    const size = (n: number) => scanCode('a'.repeat(n))?.length;
    expect(size(10)).toBe(21);
    // 152글자까지는 조금 가려져도 읽히는 수준, 넘으면 칸이 너무 작아지지 않게 수준을 낮춤
    expect([size(152), size(153)]).toEqual([49, 45]);
    expect(size(858)).toBe(97);
    expect(scanCode('a'.repeat(859))).toBeNull();
    expect(scanCode('a'.repeat(40), { version: 1, level: 'mid' })).toBeNull();
  });

  it('비밀방·편성·많이 바꾼 내 맵 주소도 휴대폰 화면에서 읽을 만한 크기로 만들어진다', () => {
    // 720 너비 화면에 560으로 그림. 칸 하나가 7이면 폰에서 약 3.5픽셀
    const cell = (url: string) => Math.floor(560 / (scanCode(url)!.length + 8));
    expect(cell(inviteUrl(HOME, { roomId: 'a'.repeat(20), password: '등불'.repeat(6) }))).toBeGreaterThanOrEqual(8);
    expect(cell(formationUrl(HOME, autoFormation(new Rng(3), null)))).toBeGreaterThanOrEqual(12);
    for (const m of MAPS) {
      const edits = Object.fromEntries(m.tiles.filter(canPaint).map((t) => [t.id, 'jail' as const]));
      expect(cell(mapUrl(HOME, myMapId(m, edits, '아주아주긴내맵이름열두')))).toBeGreaterThanOrEqual(6);
    }
  });
});
