// 연전 [제안]: 같은 자리·편성으로 3판·5판을 이어 하고 순위 점수를 더함.
// 원작의 대회 방(토너먼트)은 서버 단계. 이것은 한 기기에서 하는 작은 대회.
import { parseLobbyState, type RoomSettings, type Seat } from './lobby';

/** 연전 길이 (1 = 한 판만) */
export const SERIES_LENGTHS = [1, 3, 5] as const;

export interface Series {
  /** 모두 몇 판 */
  total: number;
  /** 끝난 판마다 플레이어 번호 → 순위 (1부터) */
  ranks: number[][];
  /** 대기방 설정 (맵 무작위면 판마다 맵을 다시 고름) */
  lobby?: { room: RoomSettings; seats: Seat[] };
}

/** 순위 점수: 꼴찌 0점, 한 계단 오를 때마다 1점 (4명이면 3·2·1·0) [제안] */
export function seriesPoints(rank: number, players: number): number {
  return Math.max(0, players - rank);
}

export function newSeries(total: number, lobby?: Series['lobby']): Series {
  return { total, ranks: [], ...(lobby ? { lobby } : {}) };
}

/** 한 판 결과 더하기. rows: 플레이어 번호와 순위 */
export function addSeriesGame(s: Series, rows: readonly { player: number; rank: number }[]): Series {
  const ranks: number[] = [];
  for (const r of rows) ranks[r.player] = r.rank;
  return { ...s, ranks: [...s.ranks, ranks] };
}

export function seriesDone(s: Series): boolean {
  return s.ranks.length >= s.total;
}

export interface SeriesRow {
  player: number;
  name: string;
  points: number;
  /** 1위 한 판 수 (점수가 같으면 많은 쪽이 앞) */
  firsts: number;
  /** 1부터, 점수·1위 수가 같으면 같은 순위 */
  place: number;
}

/** 지금까지 순위표 */
export function seriesStandings(s: Series, names: readonly string[]): SeriesRow[] {
  const n = names.length;
  const rows = names.map((name, player) => {
    const got = s.ranks.map((g) => g[player]).filter((r): r is number => typeof r === 'number');
    return { player, name, points: got.reduce((t, r) => t + seriesPoints(r, n), 0), firsts: got.filter((r) => r === 1).length, place: 0 };
  });
  rows.sort((a, b) => b.points - a.points || b.firsts - a.firsts || a.player - b.player);
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.place = prev && prev.points === r.points && prev.firsts === r.firsts ? prev.place : i + 1;
  });
  return rows;
}

export function parseSeries(v: unknown): Series | null {
  const s = v as Partial<Series> | null;
  if (!s || typeof s !== 'object' || !SERIES_LENGTHS.includes(s.total as 1 | 3 | 5) || s.total === 1 || !Array.isArray(s.ranks)) return null;
  const ranks = s.ranks.filter((g): g is number[] => Array.isArray(g) && g.every((r) => r === null || (Number.isInteger(r) && r >= 1)));
  if (ranks.length !== s.ranks.length || ranks.length >= s.total!) return null;
  const lobby = s.lobby ? parseLobbyState(JSON.stringify(s.lobby), 1) : null;
  return { total: s.total!, ranks: ranks.map((g) => [...g]), ...(lobby ? { lobby } : {}) };
}
