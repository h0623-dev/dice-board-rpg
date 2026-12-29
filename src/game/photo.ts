// 판 사진 찍기 [제안 2026-12-29]: 사진 크기와 아래 띠에 적을 글만 셈 (그리기는 photoPanel.ts)
import { playerDistance, type GameState } from '../rules';

/** 사진은 화면보다 1.5배 촘촘하게 (가로 1080) */
export const PHOTO_SCALE = 1.5;
/** 플레이어를 한 줄에 놓는 수 (다섯부터는 두 줄로, 이름이 눌리지 않게) */
export const photoCols = (players: number): number => (players > 4 ? 3 : players);
/** 사진 아래 게임 이름과 플레이어 줄이 들어가는 띠 높이 */
export const photoBand = (players: number): number => 66 + Math.ceil(players / photoCols(players)) * 38;

export interface PhotoInfo {
  /** 맵 · 몇 턴 */
  where: string;
  date: string;
  /** 둔 차례대로: 이름과 남은 칸 */
  players: { player: number; name: string; left: string; mine: boolean }[];
}

/** 이 장면의 글. me = 이 기기 사람들 */
export function photoInfo(s: GameState, me: ReadonlySet<number>, now: Date): PhotoInfo {
  return {
    where: `${s.map.name} · ${s.turn.number}턴`,
    date: `${now.getFullYear()}. ${now.getMonth() + 1}. ${now.getDate()}.`,
    players: s.order.map((p) => {
      const d = playerDistance(s, p);
      return { player: p, name: s.players[p].name, left: d === 0 ? '도착' : `${d}칸`, mine: me.has(p) };
    }),
  };
}
