// 결과 그림에 적을 글 [제안 2026-12-28]. 화면과 무관한 순수 코드 (시험 tests/result-view.test.ts)
import { ROUND_LIMIT, SIDE_NAMES, championChessman, gameResult, type GameState } from '../rules';

export interface ResultCardRow {
  player: number;
  rank: number;
  name: string;
  /** 나 (여러 명이 한 기기로 했으면 모두) */
  mine: boolean;
  /** 이긴 쪽 (팀전은 이긴 편 모두) */
  won: boolean;
  chessmen: string[];
  /** 「도착」 또는 「n칸 남음」 */
  goal: string;
  battleWins: number;
}

export interface ResultCard {
  /** 크게 적을 말: 1위 · 승리 · 시간 초과 */
  big: string;
  /** 그림의 주인공 이름과 체스맨 */
  name: string;
  hero: string | null;
  heroRank: number;
  /** 이긴 판(또는 구경한 판의 승자)이면 금빛으로 */
  won: boolean;
  line: string;
  place: string;
  /** 2026년 12월 28일 */
  date: string;
  rows: ResultCardRow[];
}

/** 2026년 12월 28일. 알 수 없으면 빈 글 */
export function dayText(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** humans: 이 기기의 사람. 여럿이면 가장 앞선 사람이 주인공, 없으면(구경) 1위 */
export function resultCard(s: GameState, humans: ReadonlySet<number>, at: string, order: string | null = null): ResultCard {
  const rows = gameResult(s);
  const team = new Set(rows.map((r) => r.alliance)).size < rows.length;
  const winSide = rows[0]?.alliance;
  const wins = (r: (typeof rows)[number]) => !s.forfeit && (team ? r.alliance === winSide : r.rank === 1);
  const hero = rows.find((r) => humans.has(r.player)) ?? rows[0];
  const won = !!hero && wins(hero);
  const turns = s.turn.number;
  const line = s.forfeit
    ? `${ROUND_LIMIT}바퀴 동안 아무도 첫 등불을 밝히지 못했다`
    : team
      ? won
        ? `${SIDE_NAMES[winSide]}, ${turns}턴 만에 첫 등불을 밝혔다`
        : `${turns}턴의 싸움 끝에 ${SIDE_NAMES[winSide]}이 첫 등불을 밝혔다`
      : won
        ? `${turns}턴 만에 첫 등불을 밝혔다`
        : `${turns}턴의 싸움 끝에 ${rows[0].name}의 등불이 켜졌다`;
  return {
    big: s.forfeit ? '시간 초과' : team ? (won ? '승리' : '패배') : `${hero.rank}위`,
    name: order && humans.has(hero.player) ? `${order} ${hero.name}` : hero.name,
    hero: championChessman(s, hero.player),
    heroRank: hero.rank,
    won,
    line,
    place: `${s.map.name} · ${team ? '팀전' : `${rows.length}명 개인전`}`,
    date: dayText(at),
    rows: rows.map((r) => ({
      player: r.player,
      rank: r.rank,
      name: team ? `${SIDE_NAMES[r.alliance]} · ${r.name}` : r.name,
      mine: humans.has(r.player),
      won: wins(r),
      chessmen: s.units.filter((u) => u.owner === r.player).flatMap((u) => u.members.map((m) => m.chessman)),
      goal: r.distance === 0 ? '도착' : `${r.distance}칸 남음`,
      battleWins: r.battleWins,
    })),
  };
}
