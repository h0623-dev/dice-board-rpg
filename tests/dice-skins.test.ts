import { describe, expect, it } from 'vitest';
import { BADGE_IDS, DICE_SKINS, STORY_MAPS, achievements, diceOfFeat, diceSkin, emptySave, keepDice, openDice, parseSave, withDie, type ChronicleSave } from '../src/rules';

const maps = STORY_MAPS.map((m) => m.id);
const won: ChronicleSave = { ...emptySave(), games: 10, wins: 1 };

/** 밝기 대비 (1~21) */
const light = (c: number) => {
  const [r, g, b] = [c >> 16, (c >> 8) & 255, c & 255].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number, b: number) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

describe('주사위 꾸미기', () => {
  it('칭호마다 주사위가 꼭 하나씩, 처음부터 쓰는 것은 상아 하나', () => {
    expect(DICE_SKINS.filter((d) => d.feat === null).map((d) => d.id)).toEqual(['ivory']);
    expect(DICE_SKINS.flatMap((d) => d.feat ?? []).sort()).toEqual([...BADGE_IDS].sort());
    expect(new Set(DICE_SKINS.map((d) => d.id)).size).toBe(DICE_SKINS.length);
    expect(new Set(DICE_SKINS.map((d) => d.name)).size).toBe(DICE_SKINS.length);
    for (const id of BADGE_IDS) expect(diceOfFeat(id)?.feat).toBe(id);
  });

  it('어느 주사위든 눈이 잘 보임 (밝은 면과 그늘진 면 모두)', () => {
    for (const d of DICE_SKINS) {
      expect(contrast(d.ink, d.body), `${d.name} 눈`).toBeGreaterThan(4.5);
      expect(contrast(d.ink, d.shade), `${d.name} 그늘 눈`).toBeGreaterThan(3);
      expect(contrast(d.one, d.body), `${d.name} 1`).toBeGreaterThan(3);
    }
  });

  it('이룬 칭호의 주사위만 열리고, 잠긴 것은 고를 수 없음', () => {
    expect(openDice(emptySave(), maps)).toEqual(['ivory']);
    expect(openDice(won, maps)).toEqual(['ivory', 'ember', 'leather']);
    expect(withDie(won, 'ember', maps).die).toBe('ember');
    expect(withDie(won, 'gold', maps)).toBe(won);
    expect(withDie(withDie(won, 'ember', maps), 'ivory', maps).die).toBeUndefined();
  });

  it('한 번 열린 주사위는 칭호 조건이 풀려도 계속 쓸 수 있음', () => {
    const rich = { ...emptySave(), oil: 1000 };
    const saved = withDie(rich, 'violet', maps);
    const poor = parseSave(JSON.stringify(keepDice({ ...saved, oil: 0 }, maps)));
    expect(achievements(poor, maps).find((a) => a.id === 'oil-baron')!.now).toBe(0);
    expect(openDice(poor, maps)).toContain('violet');
    expect(diceSkin(poor.die).name).toBe('등유 보라');
    // 더 열릴 것이 없으면 같은 기록 그대로
    expect(keepDice(poor, maps)).toBe(poor);
  });

  it('「최근 기록」 칭호가 새 판에 밀려 풀려도 읽을 때 적어 둔 주사위는 남음', () => {
    const row = { name: '아린', human: true, rank: 1, side: 0, distance: 0, battleWins: 20, gp: 1 };
    const entry = { at: 'a', mapId: maps[0], mapName: '', turns: 30, team: false, rows: [row], oil: 0 };
    const now = keepDice({ ...emptySave(), entries: [entry] }, maps);
    expect(now.dice).toContain('crimson');
    const later = keepDice(parseSave(JSON.stringify({ ...now, entries: [] })), maps);
    expect(achievements(later, maps).find((a) => a.id === 'duelist')!.now).toBe(0);
    expect(openDice(later, maps)).toContain('crimson');
  });

  it('깨진 값·모르는 주사위·열지 않은 주사위는 상아로', () => {
    const read = (x: object) => parseSave(JSON.stringify({ ...emptySave(), ...x }));
    expect(read({ die: 'gold' }).die).toBeUndefined();
    expect(read({ die: 'nope', dice: ['nope', 'ivory', 3, 'gold', 'gold'] })).toMatchObject({ dice: ['gold'] });
    expect(read({ die: 'nope', dice: 'gold' }).dice).toBeUndefined();
    expect(read({ die: 'gold', dice: ['gold'] }).die).toBe('gold');
    expect(diceSkin(undefined).id).toBe('ivory');
  });
});
