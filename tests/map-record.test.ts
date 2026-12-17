import { describe, expect, it } from 'vitest';
import { addGame, emptySave, mapRecordLine, type ChronicleEntry } from '../src/rules/chronicle';

const game = (turns: number, rank: number, extra: Partial<ChronicleEntry> = {}): ChronicleEntry => ({
  at: '2026-12-17T00:00:00Z',
  mapId: 'm1',
  mapName: '등대 길',
  turns,
  team: false,
  oil: 0,
  // 순위 순서대로
  rows: [
    { name: '나', human: true, rank, side: 0, distance: 0, battleWins: 0, gp: 0 },
    { name: '봇', human: false, rank: rank === 1 ? 2 : 1, side: 1, distance: 0, battleWins: 0, gp: 0 },
  ].sort((a, b) => a.rank - b.rank),
  ...extra,
});

describe('맵 기록 알림', () => {
  it('첫 승리, 최단 기록, 그 밖에는 없음', () => {
    let s = emptySave();
    expect(mapRecordLine(s, game(20, 1))).toBe('등대 길에서 처음 이겼어요 · 20턴');
    s = addGame(s, game(20, 1));
    expect(mapRecordLine(s, game(17, 1))).toBe('★ 등대 길 최단 기록! 17턴 (이전 20턴)');
    expect(mapRecordLine(s, game(20, 1))).toBeNull();
    expect(mapRecordLine(s, game(10, 2))).toBeNull();
    expect(mapRecordLine(s, game(10, 1, { forfeit: true }))).toBeNull();
  });
});

import { mapRecordSummary } from '../src/rules/chronicle';

describe('판 시작 때 맵 기록', () => {
  it('판·승·최단', () => {
    let s = emptySave();
    expect(mapRecordSummary(s, 'm1')).toBeNull();
    s = addGame(s, game(30, 2));
    expect(mapRecordSummary(s, 'm1')).toBe('이 맵 내 기록 · 1판 0승');
    s = addGame(s, game(22, 1));
    expect(mapRecordSummary(s, 'm1')).toBe('이 맵 내 기록 · 2판 1승 · 최단 22턴');
  });
});
