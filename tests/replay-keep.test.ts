import { describe, expect, it } from 'vitest';
import { MAX_KEPT, MAX_REPLAYS, addReplay, emptyReplays, keptReplays, parseReplays, toggleKeep, type ReplayRecord, type ReplaySave } from '../src/rules/replay';
import { MAPS } from '../src/rules';

const rec = (i: number): ReplayRecord => ({
  at: `2026-12-${String(i).padStart(2, '0')}T00:00:00.000Z`,
  mapId: MAPS[0].id,
  seed: i,
  players: [{ name: '나', units: [] }],
  summonCap: null,
  itemPool: null,
  startHand: null,
  actions: [{ type: 'roll', unit: 'u' }],
});

const keep = (s: ReplaySave, at: string): ReplaySave => {
  const r = toggleKeep(s, at);
  if (typeof r === 'string') throw new Error(r);
  return r;
};

describe('다시보기 보관', () => {
  it('보관한 판은 최근 판에서 밀려나도 남음', () => {
    let s = emptyReplays();
    s = addReplay(s, rec(1));
    s = keep(s, rec(1).at);
    for (let i = 2; i <= 9; i++) s = addReplay(s, rec(i));
    expect(s.items.filter((r) => !r.kept)).toHaveLength(MAX_REPLAYS);
    expect(keptReplays(s).map((r) => r.at)).toEqual([rec(1).at]);
    // 새 판이 앞
    expect(s.items[0].at).toBe(rec(9).at);
    // 저장했다가 읽어도 그대로
    expect(parseReplays(JSON.stringify(s))).toEqual(s);
  });
  it('보관은 MAX_KEPT판까지, 풀면 최근 판이 아니면 사라짐', () => {
    let s = emptyReplays();
    for (let i = 1; i <= MAX_KEPT; i++) s = keep(addReplay(s, rec(i)), rec(i).at);
    s = addReplay(s, rec(MAX_KEPT + 1));
    expect(typeof toggleKeep(s, rec(MAX_KEPT + 1).at)).toBe('string');
    for (let i = 10; i <= 16; i++) s = addReplay(s, rec(i));
    expect(keptReplays(s)).toHaveLength(MAX_KEPT);
    s = keep(s, rec(1).at);
    expect(s.items.some((r) => r.at === rec(1).at)).toBe(false);
    expect(typeof toggleKeep(s, 'none')).toBe('string');
  });
});
