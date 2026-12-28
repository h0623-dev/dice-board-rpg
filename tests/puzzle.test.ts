import { describe, expect, it } from 'vitest';
import { applyAction, answerPuzzle, legalActions, parsePuzzles, puzzleId, puzzleResult, puzzleRight, puzzleScore, replayStateAt, winRate, type Puzzle } from '../src/rules';
import data from '../src/game/puzzles.json';

const list = data as unknown as (Puzzle & { note: string })[];

describe('실린 한 수 문제', () => {
  it('이름표가 겹치지 않음', () => {
    expect(new Set(list.map(puzzleId)).size).toBe(list.length);
  });

  it.each(list.map((p, i) => [i + 1, p] as const))('%i번: 장면이 되살아나고 답이 뚜렷함', (_n, p) => {
    const s = replayStateAt(p.record, p.at);
    expect(s.pending.kind).not.toBe('over');
    expect('player' in s.pending && s.pending.player).toBe(p.seat);
    const acts = legalActions(s);
    // 규칙이 바뀌어 고를 수가 달라지면 여기서 걸림 → npm run puzzles -- --measure src/game/puzzles.json
    expect(acts).toHaveLength(p.rates.length);
    for (const a of acts) expect(() => applyAction(s, a)).not.toThrow();
    const [best, next] = [...p.rates].sort((a, b) => b - a);
    expect(best - next).toBeGreaterThan(5);
    expect(p.games).toBeGreaterThanOrEqual(1000);
    expect(p.note.length).toBeGreaterThan(30);
    // 기록은 문제 장면까지만 (뒤를 담지 않음)
    expect(p.record.actions).toHaveLength(p.at + 1);
  });
});

describe('1위 확률', () => {
  it('같은 번호로 재면 같은 값이고, 상태를 바꾸지 않음', () => {
    const s = replayStateAt(list[0].record, list[0].at);
    const before = JSON.stringify(s);
    const a = legalActions(s)[1];
    expect(winRate(s, a, list[0].seat, 6, 3)).toBe(winRate(s, a, list[0].seat, 6, 3));
    expect(JSON.stringify(s)).toBe(before);
  });

  it('실린 답의 순서가 지금 규칙에서도 맞음 (차이가 가장 큰 문제로)', () => {
    const p = list[0];
    const s = replayStateAt(p.record, p.at);
    const got = legalActions(s).map((a) => winRate(s, a, p.seat, 40, 17));
    expect(got.indexOf(Math.max(...got))).toBe(p.rates.indexOf(Math.max(...p.rates)));
  });
});

describe('답 기록', () => {
  const p = list[0];
  const best = p.rates.indexOf(Math.max(...p.rates));

  it('처음 고른 수만 남음', () => {
    const wrong = answerPuzzle(parsePuzzles(null), p, 1 - best);
    expect(puzzleResult(wrong, p)).toBe(false);
    expect(puzzleResult(answerPuzzle(wrong, p, best), p)).toBe(false);
    expect(puzzleResult(parsePuzzles(null), p)).toBeNull();
  });

  it('맞힌 개수', () => {
    const save = answerPuzzle(parsePuzzles(null), p, best);
    expect(puzzleScore(save, list)).toEqual({ total: list.length, tried: 1, right: 1 });
  });

  it('거의 같은 수는 함께 맞은 것으로', () => {
    expect(puzzleRight([50, 48.5, 40], 1)).toBe(true);
    expect(puzzleRight([50, 47, 40], 1)).toBe(false);
    expect(puzzleRight([50, 47], -1)).toBe(false);
  });

  it('깨진 기록은 빈 기록으로', () => {
    for (const raw of ['', '{', '[]', '{"version":2}', '{"version":1,"first":[]}']) expect(parsePuzzles(raw)).toEqual({ version: 1, first: {} });
    expect(parsePuzzles('{"version":1,"first":{"a":1,"b":"x","c":-1}}').first).toEqual({ a: 1 });
  });
});
