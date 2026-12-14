import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM, addSeriesGame, defaultSeats, newSeries, parseLobbyState, parseOngoing, parseSeries, seriesDone, seriesPoints, seriesStandings } from '../src/rules';

const rows = (ranks: number[]) => ranks.map((rank, player) => ({ player, rank }));

describe('연전', () => {
  it('순위 점수: 꼴찌 0점, 한 계단마다 1점', () => {
    expect([1, 2, 3, 4].map((r) => seriesPoints(r, 4))).toEqual([3, 2, 1, 0]);
    expect(seriesPoints(1, 2)).toBe(1);
  });

  it('판을 더하면 점수가 쌓이고, 정한 판 수가 되면 끝', () => {
    let s = newSeries(3);
    s = addSeriesGame(s, rows([1, 2, 3, 4]));
    s = addSeriesGame(s, rows([2, 1, 4, 3]));
    expect(seriesDone(s)).toBe(false);
    s = addSeriesGame(s, rows([4, 1, 2, 3]));
    expect(seriesDone(s)).toBe(true);
    const t = seriesStandings(s, ['가', '나', '다', '라']);
    expect(t.map((r) => [r.name, r.points, r.place])).toEqual([
      ['나', 8, 1],
      ['가', 5, 2],
      ['다', 3, 3],
      ['라', 2, 4],
    ]);
  });

  it('점수가 같으면 1위 많은 쪽이 앞, 그것도 같으면 같은 순위', () => {
    let s = newSeries(3);
    s = addSeriesGame(s, rows([1, 3, 2]));
    s = addSeriesGame(s, rows([3, 2, 1]));
    // 가 2+0=2, 나 0+1=1, 다 1+2=3 → 다, 가, 나
    expect(seriesStandings(s, ['가', '나', '다']).map((r) => r.name)).toEqual(['다', '가', '나']);
    const tie = addSeriesGame(addSeriesGame(newSeries(3), rows([1, 2])), rows([2, 1]));
    expect(seriesStandings(tie, ['가', '나']).map((r) => r.place)).toEqual([1, 1]);
  });

  it('저장 글 읽기: 한 판짜리·끝난 연전·이상한 순위는 버리고, 대기방 설정은 살림', () => {
    const lobby = { room: { ...DEFAULT_ROOM, randomMap: true }, seats: defaultSeats(3) };
    const s = addSeriesGame(newSeries(3, lobby), rows([1, 2, 3, 4]));
    const back = parseSeries(JSON.parse(JSON.stringify(s)));
    expect(back?.ranks).toEqual([[1, 2, 3, 4]]);
    expect(back?.lobby?.room.randomMap).toBe(true);
    expect(parseSeries({ total: 1, ranks: [] })).toBeNull();
    expect(parseSeries({ total: 3, ranks: [[1], [1], [1]] })).toBeNull();
    expect(parseSeries({ total: 3, ranks: [[0]] })).toBeNull();
    expect(parseSeries(null)).toBeNull();
  });

  it('대기방 설정에 연전 판 수가 남음', () => {
    const raw = JSON.stringify({ room: { ...DEFAULT_ROOM, series: 5 }, seats: defaultSeats(1) });
    expect(parseLobbyState(raw, 1)?.room.series).toBe(5);
    expect(parseLobbyState(JSON.stringify({ room: { ...DEFAULT_ROOM, series: 4 }, seats: defaultSeats(1) }), 1)?.room.series).toBeUndefined();
    expect(parseOngoing('{}')).toBeNull();
  });
});
