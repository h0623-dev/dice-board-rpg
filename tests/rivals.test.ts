import { describe, expect, it } from 'vitest';
import { MAX_RIVALS, addGame, chronicleEntry, emptySave, parseSave, rivalRanking, sampleConfig, simulate } from '../src/rules';

const done = (seed: number) => simulate(sampleConfig(seed, 4)).state;

describe('자주 만난 상대 (온라인 상대 전적) [제안]', () => {
  it('온라인 판의 다른 사람만 적고, 내 순위가 앞이면 이김', () => {
    const s = done(3);
    const [first, second] = s.ranking!;
    const e = chronicleEntry(s, [first], 'a', undefined, true, [first, second]);
    expect(e.rivals).toEqual([s.players[second].name]);
    let save = addGame(emptySave(), e);
    expect(save.rivals![s.players[second].name]).toEqual({ games: 1, wins: 1 });
    // 같은 상대에게 진 판
    save = addGame(save, chronicleEntry(s, [second], 'b', undefined, true, [first]));
    expect(save.rivals![s.players[first].name]).toEqual({ games: 1, wins: 0 });
    expect(rivalRanking(save)).toHaveLength(2);
  });

  it('상대 없는 판은 전적을 만들지 않음', () => {
    const s = done(4);
    const save = addGame(emptySave(), chronicleEntry(s, [0], 'a'));
    expect(save.rivals).toBeUndefined();
  });

  it('저장 읽기: 이상한 값은 버리고 많이 만난 순으로 자름', () => {
    const rivals: Record<string, unknown> = { 나쁜값: { games: 'x' }, 넘침: { games: 2, wins: 9 } };
    for (let i = 0; i < MAX_RIVALS + 5; i++) rivals[`p${i}`] = { games: 3 + i, wins: 1 };
    const save = parseSave(JSON.stringify({ ...emptySave(), rivals }));
    const names = Object.keys(save.rivals!);
    expect(names).toHaveLength(MAX_RIVALS);
    expect(names).not.toContain('나쁜값');
    expect(rivalRanking(save)[0].name).toBe(`p${MAX_RIVALS + 4}`);
    expect(parseSave(JSON.stringify({ ...emptySave(), rivals: { 넘침: { games: 2, wins: 9 } } })).rivals).toEqual({ 넘침: { games: 2, wins: 2 } });
  });
});

describe('상대 전적 한 줄', () => {
  it('만난 사람만 줄이 나옴', async () => {
    const { rivalLine, rivalRecord } = await import('../src/rules');
    const save = { ...emptySave(), rivals: { 달빛: { games: 7, wins: 4 } } };
    expect(rivalLine(save, '달빛')).toBe('나와 7판 4승 3패');
    expect(rivalRecord(save, '달빛')).toBe('전적 4승 3패');
    expect(rivalLine(save, '모름')).toBeNull();
  });
});
