// 도전장 [제안 2026-12-29]: 내가 둔 판을 친구에게 보내, 같은 맵·편성·주사위로 내 자리에 앉아 겨루게 함.
// 판 기록은 다시보기 주소와 똑같이 서버에 맡기고(7일), 주소에 겨룰 자리만 더함 (?watch=번호&duel=자리).
// 규칙 엔진이 시드 고정이라 같은 수를 두면 주사위도 같음. 화면(Phaser) 없이 셈과 글만 다룸.
import { gameResult, replayToEnd, type GameState, type ReplayRecord } from '../rules';

export interface Duel {
  /** 도전장을 보낸 사람 */
  from: string;
  seat: number;
  /** 몇 번째 도전인지 */
  tries: number;
}

export interface DuelScore {
  rank: number;
  /** 도착까지 남은 칸 (0 = 도착) */
  distance: number;
  /** 판이 끝난 턴 */
  turn: number;
  wins: number;
}

export function duelScore(end: GameState, seat: number): DuelScore | null {
  const row = gameResult(end).find((r) => r.player === seat);
  return row ? { rank: row.rank, distance: row.distance, turn: end.turn.number, wins: row.battleWins } : null;
}

/** 보낸 사람의 기록. 끝까지 안 간 판이거나 깨졌거나 없는 자리면 null */
export function sentScore(r: ReplayRecord, seat: number): DuelScore | null {
  try {
    const end = replayToEnd(r);
    return end.pending.kind === 'over' && !end.forfeit ? duelScore(end, seat) : null;
  } catch {
    return null;
  }
}

/** 「1위 · 32턴 · 전투 3승」, 도착 못 했으면 남은 칸 */
export function scoreText(s: DuelScore): string {
  return `${s.rank}위 · ${s.distance === 0 ? `${s.turn}턴` : `남은 ${s.distance}칸`} · 전투 ${s.wins}승`;
}

/** 견주는 차례: 순위 → 남은 칸 → (둘 다 1위면) 빠른 턴 → 전투 승. won: 1 이김, 0 비김, -1 짐 */
export function compareDuel(sent: DuelScore, mine: DuelScore, from: string): { won: -1 | 0 | 1; line: string } {
  const pick = (d: number, why: string) => {
    const won = d > 0 ? 1 : -1;
    return { won, line: `${won > 0 ? '도전 성공!' : '아깝네요!'} ${why}` } as const;
  };
  if (sent.rank !== mine.rank) return pick(sent.rank - mine.rank, `${from} ${sent.rank}위 · 나 ${mine.rank}위`);
  const same = `똑같이 ${mine.rank}위`;
  if (sent.distance !== mine.distance) return pick(sent.distance - mine.distance, `${same}, 남은 칸 ${from} ${sent.distance} · 나 ${mine.distance}`);
  if (mine.rank === 1 && sent.turn !== mine.turn) return pick(sent.turn - mine.turn, `${same}, ${from} ${sent.turn}턴 · 나 ${mine.turn}턴`);
  if (sent.wins !== mine.wins) return pick(mine.wins - sent.wins, `${same}, 전투 승 ${from} ${sent.wins} · 나 ${mine.wins}`);
  return { won: 0, line: `비겼어요! ${same}, 전투 승까지 같아요` };
}

/** 받은 기록에서 겨룰 자리의 이름만 내 이름으로 (주사위와 규칙은 그대로) */
export function duelRecord(r: ReplayRecord, seat: number, me: string): ReplayRecord {
  return { ...r, players: r.players.map((p, i) => (i === seat ? { ...p, name: me } : p)) };
}

/** 함께 보낼 글 */
export function duelInvite(mapName: string, players: number, s: DuelScore): string {
  return `굴려라 기사단 도전장 — ${mapName}, ${players}명 중 ${scoreText(s)}! 똑같은 판에서 나를 이겨 보세요 ▶`;
}

export function duelReply(mapName: string, sent: DuelScore, mine: DuelScore, d: Duel): string {
  const { won } = compareDuel(sent, mine, d.from);
  const tries = d.tries > 1 ? ` (${d.tries}번째 도전)` : '';
  return `굴려라 기사단 도전장 답장 — ${mapName}, ${d.from} ${scoreText(sent)} / 나 ${scoreText(mine)}${tries}. ${won > 0 ? '내가 이겼어요! 다시 겨뤄 볼래요?' : won < 0 ? '이번에는 졌어요. 내 판도 구경해 보세요' : '비겼어요! 한 번 더 겨뤄 볼래요?'} ▶`;
}
