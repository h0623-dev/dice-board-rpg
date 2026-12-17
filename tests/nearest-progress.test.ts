import { describe, expect, it } from 'vitest';
import { emptySave, nearestProgress } from '../src/rules/chronicle';

describe('다음 칭호까지', () => {
  it('나아간 칭호 중 가장 가까운 것', () => {
    const before = { ...emptySave(), games: 7, wins: 1, oil: 100 };
    const after = { ...before, games: 8, oil: 150 };
    const n = nearestProgress(before, after, []);
    expect(n?.id).toBe('ten-marches');
    expect(n?.now).toBe(8);
  });
  it('이번에 이룬 칭호와 나아가지 않은 칭호는 빼고, 없으면 null', () => {
    const before = { ...emptySave(), games: 9, wins: 1 };
    const after = { ...before, games: 10 };
    // 열 번의 행군은 이룸 → 백전노장(10/100)이 나아감
    expect(nearestProgress(before, after, [])?.id).toBe('veteran');
    expect(nearestProgress(after, after, [])).toBeNull();
  });
});
