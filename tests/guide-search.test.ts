import { describe, expect, it, vi } from 'vitest';
import { CHESSMEN, ITEMS, TILE_KINDS, TILE_NAMES } from '../src/rules';

vi.mock('phaser', () => ({ GameObjects: {}, Scene: class {}, default: {} }));

const { ABILITY_ENTRIES, searchGuide, whoText } = await import('../src/game/guideSearch');
const { abilityText } = await import('../src/game/chessmanInfo');
const names = (q: string) => searchGuide(q).map((e) => `${e.kind}:${e.name}`);

describe('규칙 안내 찾기', () => {
  it('모든 칸·카드·체스맨이 제 이름으로 맨 앞쪽에 나옴', () => {
    for (const k of TILE_KINDS) expect(names(TILE_NAMES[k])).toContain(`tile:${TILE_NAMES[k]}`);
    for (const i of ITEMS) expect(names(i.name).slice(0, 3)).toContain(`card:${i.name}`);
    for (const c of CHESSMEN) expect(names(c.name)).toContain(`ability:${abilityText(c).name}`);
  });

  it('어빌리티 갈래에는 모든 체스맨이 꼭 한 번씩, 설명도 그 체스맨과 같음', () => {
    const all = ABILITY_ENTRIES.flatMap((e) => e.who!);
    expect(all).toHaveLength(CHESSMEN.length);
    expect(new Set(all).size).toBe(CHESSMEN.length);
    for (const e of ABILITY_ENTRIES)
      for (const c of e.who!) {
        expect(abilityText(c).name).toBe(e.name);
        expect(e.help.startsWith(abilityText(c).summary)).toBe(true);
      }
    expect(new Set(ABILITY_ENTRIES.map((e) => e.name)).size).toBe(ABILITY_ENTRIES.length);
  });

  it('이름이 맞는 것이 설명만 맞는 것보다 앞이고, 규칙은 맞는 줄만', () => {
    expect(names('감옥')[0]).toMatch(/^tile:/);
    const jail = searchGuide('지력');
    expect(jail[0].kind).toBe('ability');
    expect(jail[0].name).toMatch(/^지력 /);
    const rule = jail.find((e) => e.kind === 'rule' && e.name === '팀과 자리')!;
    for (const l of rule.help.split('\n')) expect(l).toContain('지력');
    expect(names('속성')).toContain('rule:속성');
    // 모두에게 붙는 게이지 줄로는 찾지 않음 (게이지를 깎는 연막만)
    expect(names('게이지').filter((n) => n.startsWith('ability:'))).toEqual(['ability:연막 −50']);
  });

  it('첫소리로는 이름만 찾고, 같은 것이 두 번 나오지 않음. 빈 말·없는 말은 빈 목록', () => {
    expect(names('ㅇㅁ').filter((n) => n.startsWith('card:연막'))).toHaveLength(2);
    for (const q of ['전투', '게이지', '이동', '주사위', 'ㅇ', '턴', '강행군']) {
      const got = names(q);
      expect(new Set(got).size).toBe(got.length);
    }
    expect(searchGuide('  ')).toEqual([]);
    expect(searchGuide('없는말입니다')).toEqual([]);
  });

  it('쓰는 체스맨은 셋까지만 이름', () => {
    expect(whoText(CHESSMEN.slice(0, 2))).toBe(`쓰는 체스맨: ${CHESSMEN[0].name}, ${CHESSMEN[1].name}`);
    expect(whoText(CHESSMEN.slice(0, 7))).toContain('외 4명');
  });
});
