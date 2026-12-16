import { playerDistance } from './query';
import type { GameState } from './state';

/** 판이 끝난 뒤 결과 화면의 한 줄 (기획서 3절 결과, 15절 보상) */
export interface ResultRow {
  player: number;
  /** 1부터 */
  rank: number;
  name: string;
  alliance: number;
  /** 도착 칸까지 남은 거리 (가장 앞선 유닛 기준, 도착했으면 0) */
  distance: number;
  battleWins: number;
  /** 이번 판에 얻는 GP (등유) */
  gp: number;
}

/** 판당 GP [원작]: 맵 기본 GP + 10 × (인원 − 2) */
export function matchGp(s: GameState): number {
  return s.map.baseGp + 10 * (s.players.length - 2);
}

/** 순위 배분 [개선]: 1위 100%, 2위 70%, 3위 50%, 그 외 30% */
export const RANK_SHARE = [1, 0.7, 0.5] as const;
export const OTHER_SHARE = 0.3;
/** 전투 승리 1회당 GP [개선] */
export const WIN_GP = 2;

export function rankShare(rank: number): number {
  return RANK_SHARE[rank - 1] ?? OTHER_SHARE;
}

/** 결과 화면 줄 (순위 순). 끝나지 않은 판은 남은 거리로 순위를 매겨 보여 줌 */
export function gameResult(s: GameState): ResultRow[] {
  const order = s.ranking ?? [...s.players.map((p) => p.id)].sort((a, b) => playerDistance(s, a) - playerDistance(s, b) || s.order.indexOf(a) - s.order.indexOf(b));
  const pot = matchGp(s);
  return order.map((pid, i) => {
    const p = s.players[pid];
    return {
      player: pid,
      rank: i + 1,
      name: p.name,
      alliance: p.alliance,
      distance: playerDistance(s, pid),
      battleWins: p.battleWins,
      // 바퀴 제한으로 끝난 판은 전원 몰수 [원작]
      gp: s.forfeit ? 0 : Math.floor(pot * rankShare(i + 1)) + WIN_GP * p.battleWins,
    };
  });
}
