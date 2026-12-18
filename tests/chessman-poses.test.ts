import { describe, expect, it } from 'vitest';
import manifest from '../art/manifest.json';
import { CHESSMEN } from '../src/rules';
import { chessmanPoses } from '../src/game/chessmanInfo';

describe('도감 전투 동작 그림', () => {
  it('그림이 있는 동작만 달리기·한 방·뛰어오르기 순서로', () => {
    const have = new Set(['chessman-pose-rokan-jump', 'chessman-pose-rokan-run']);
    expect(chessmanPoses('rokan', (k) => have.has(k))).toEqual([
      { key: 'chessman-pose-rokan-run', label: '달리기' },
      { key: 'chessman-pose-rokan-jump', label: '뛰어오르기' },
    ]);
    expect(chessmanPoses('bardos', (k) => have.has(k))).toEqual([]);
  });

  it('모든 체스맨의 동작 그림 3장이 manifest에 있음', () => {
    const ids = new Set(manifest.assets.map((a) => a.id));
    for (const c of CHESSMEN) expect(chessmanPoses(c.id, (k) => ids.has(k)).length, c.id).toBe(3);
  });
});
