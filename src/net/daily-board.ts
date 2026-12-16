// 오늘의 도전 순위표 [제안] (2026-12-15). 플랫폼과 무관한 순수 코드 (서버 server/src/worker.ts와 시험이 같이 씀).
// 보낸 판 기록을 처음부터 다시 돌려 확인함: 봇 차례의 행동은 봇이 실제로 둘 행동과 같아야 하고,
// 사람 행동은 규칙에 맞아야 하며, 판이 끝까지 가야 함. 그래서 순위·턴을 꾸며 낼 수 없음.
import { applyAction, botAction, createGame, dailyConfig, gameResult, type Action, type GameState } from '../rules';
import { NAME_MAX, cleanChat } from './protocol';

/** 순위표에 남기는 사람 수 */
export const BOARD_MAX = 100;
/** 화면에 보이는 줄 수 */
export const BOARD_SHOW = 20;
/** 한 판 행동 수 상한 (보통 한 판은 수백) */
export const ACTIONS_MAX = 5000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface BoardEntry {
  name: string;
  client: string;
  rank: number;
  turns: number;
  /** 처음 이 기록을 낸 때 (같은 순위·턴이면 먼저 낸 사람이 위) */
  at: number;
}

export interface BoardRow {
  place: number;
  name: string;
  rank: number;
  turns: number;
  you?: true;
}

export interface BoardView {
  day: string;
  rows: BoardRow[];
  /** 순위표에 오른 사람 수 */
  total: number;
  /** 내 자리 (목록 밖이어도) */
  mine?: BoardRow;
}

/** 서버 날짜(UTC) 기준 하루 앞뒤까지만 받음 (나라마다 날짜가 달라서) */
export function dayAccepted(day: string, now: number): boolean {
  if (!DAY.test(day)) return false;
  const t = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(t)) return false;
  const today = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.abs(t - today) <= 86_400_000;
}

/** 판 기록 확인. 맞으면 내(0번) 순위와 턴, 아니면 까닭 */
export function verifyDaily(day: string, name: string, actions: unknown): { rank: number; turns: number } | string {
  if (!DAY.test(day)) return '날짜가 올바르지 않습니다';
  if (!Array.isArray(actions) || actions.length === 0 || actions.length > ACTIONS_MAX) return '판 기록이 올바르지 않습니다';
  const { config, humans } = dailyConfig(day, name);
  let s: GameState = createGame(config).state;
  for (const a of actions as Action[]) {
    const p = s.pending;
    if (p.kind === 'over') return '판이 끝난 뒤에도 행동이 있습니다';
    if (!humans.includes(p.player) && JSON.stringify(botAction(s)) !== JSON.stringify(a)) return '봇 차례 기록이 맞지 않습니다';
    try {
      s = applyAction(s, a).state;
    } catch {
      return '규칙에 맞지 않는 행동이 있습니다';
    }
  }
  if (s.pending.kind !== 'over') return '끝나지 않은 판입니다';
  if (s.forfeit) return '아무도 도착하지 못하고 끝난 판은 순위표에 올리지 않습니다';
  const me = gameResult(s).find((r) => r.player === humans[0]);
  if (!me) return '내 자리를 찾지 못했습니다';
  return { rank: me.rank, turns: s.turn.number };
}

function better(a: { rank: number; turns: number; at: number }, b: { rank: number; turns: number; at: number }): number {
  return a.rank - b.rank || a.turns - b.turns || a.at - b.at;
}

/** 기록을 더함: 기기마다 가장 좋은 기록 하나, 좋은 순으로 BOARD_MAX명까지 */
export function addEntry(board: readonly BoardEntry[], e: BoardEntry): BoardEntry[] {
  const name = cleanChat(e.name, NAME_MAX) || '손님';
  const old = board.find((x) => x.client === e.client);
  const next = { ...e, name };
  const keep = old && better(old, next) <= 0 ? { ...old, name } : next;
  return [...board.filter((x) => x.client !== e.client), keep].sort(better).slice(0, BOARD_MAX);
}

/** 화면에 줄 순위표: 위에서 BOARD_SHOW줄, 내 자리는 따로 */
export function boardView(day: string, board: readonly BoardEntry[], client: string): BoardView {
  const rows = board.map((x, i): BoardRow => ({ place: i + 1, name: x.name, rank: x.rank, turns: x.turns, ...(x.client === client ? { you: true as const } : {}) }));
  const mine = rows.find((r) => r.you);
  return { day, rows: rows.slice(0, BOARD_SHOW), total: rows.length, ...(mine ? { mine } : {}) };
}

/** 저장된 순위표 읽기 (모양이 틀린 줄은 버림) */
export function parseBoard(v: unknown): BoardEntry[] {
  if (!Array.isArray(v)) return [];
  const int = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n > 0;
  return v.filter((x): x is BoardEntry => !!x && typeof x === 'object' && typeof x.name === 'string' && typeof x.client === 'string' && int(x.rank) && int(x.turns) && typeof x.at === 'number').slice(0, BOARD_MAX);
}

/** 순위표 기록의 판 기록 저장 열쇠 (다시보기용) */
export function replayKey(day: string, client: string): string {
  return `dailyrec:${day}:${client}`;
}

/** 순위표 n번째(1부터) 자리의 기기 번호 */
export function clientAt(board: readonly BoardEntry[], place: number): string | null {
  return Number.isInteger(place) && place >= 1 && place <= board.length ? board[place - 1].client : null;
}
