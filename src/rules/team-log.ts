import { CHESSMEN } from './data/chessmen';
import type { ChronicleEntry } from './chronicle';
import type { UnitConfig } from './game/setup';
import { SLOT_ORDER, formationProblems } from './lobby';

/**
 * 편성 성적 [제안 2026-12-30]: 내가 짠 편성마다 몇 판을 하고 몇 번 이겼나.
 * 둘이 하는 판과 여섯이 하는 판은 이기기 쉬운 정도가 달라, 모두 실력이 같을 때 이길 판 수(par)를 함께 셈.
 */
export interface TeamRecord {
  /** formationKey: 팀·자리 순서와 상관없이 같은 편성이면 같음 */
  key: string;
  games: number;
  wins: number;
  /** 모두 실력이 같을 때 이길 판 수 (넷이 한 판이면 0.25) */
  par: number;
  /** 최근 판부터 [내 순위(몰수는 0), 이겼으면 1] */
  recent: [rank: number, won: 0 | 1][];
  /** 마지막으로 쓴 때 */
  at: string;
}

/** 최근에 쓴 편성부터 */
export type TeamLog = TeamRecord[];

export const MAX_TEAMS = 40;
export const TEAM_RECENT = 8;
/** 이만큼은 해야 잘 맞는지 말함 */
export const TEAM_ENOUGH = 5;

/** 팀·자리 순서와 상관없이 같은 편성인지 가리는 열쇠 */
export function formationKey(units: readonly UnitConfig[]): string {
  return units
    .map((u) => u.members.map((m) => `${m.slot}:${m.chessman}`).sort().join('+'))
    .sort()
    .join('/');
}

/** 열쇠 → 편성. 사라진 체스맨이 있거나 모양이 틀리면 null */
export function unitsOfKey(key: string): UnitConfig[] | null {
  const units: UnitConfig[] = [];
  for (const team of key.split('/')) {
    const members: UnitConfig['members'] = [];
    for (const part of team.split('+')) {
      const [slot, id, more] = part.split(':');
      const at = SLOT_ORDER.find((s) => s === slot);
      if (!at || more !== undefined || !CHESSMEN.some((c) => c.id === id)) return null;
      members.push({ chessman: id, slot: at });
    }
    units.push({ members: members.sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot)) });
  }
  return formationProblems(units, null).length ? null : units;
}

const cents = (n: number): number => Math.round(n * 1000) / 1000;

/** 끝난 판 하나를 더함. 내 자리가 하나인 판만 (한 기기에서 여럿이 하면 누구 편성인지 가릴 수 없음) */
export function addTeamGame(log: TeamLog, units: readonly UnitConfig[], e: ChronicleEntry, won: boolean): TeamLog {
  const mine = e.rows.filter((r) => r.human);
  const key = formationKey(units);
  if (mine.length !== 1 || !unitsOfKey(key)) return log;
  const old = log.find((t) => t.key === key) ?? { key, games: 0, wins: 0, par: 0, recent: [], at: e.at };
  const next: TeamRecord = {
    key,
    games: old.games + 1,
    wins: old.wins + (won ? 1 : 0),
    par: cents(old.par + 1 / Math.max(1, new Set(e.rows.map((r) => r.side)).size)),
    recent: [[e.forfeit ? 0 : mine[0].rank, won ? 1 : 0] as [number, 0 | 1], ...old.recent].slice(0, TEAM_RECENT),
    at: e.at,
  };
  const all = [next, ...log.filter((t) => t.key !== key)];
  if (all.length <= MAX_TEAMS) return all;
  // 자리가 없으면 가장 적게 쓴 편성을 (같으면 오래된 것부터) 지움. 방금 쓴 편성은 남김
  const least = all.slice(1).reduce((a, b) => (b.games <= a.games ? b : a));
  return all.filter((t) => t !== least);
}

export type TeamSort = 'most' | 'best' | 'last';

/** 판 하나에 보통보다 얼마나 더 이겼나. 판이 모자란 편성은 거의 0으로 봄 (한 판 이긴 편성이 맨 위로 오지 않게) */
const edge = (t: TeamRecord): number => ((t.wins - t.par) / (t.games + TEAM_ENOUGH)) * (t.games < TEAM_ENOUGH ? 0.01 : 1);

export function sortTeams(log: TeamLog, by: TeamSort): TeamLog {
  const score = (t: TeamRecord): number => (by === 'most' ? t.games : by === 'best' ? edge(t) : 0);
  return [...log].sort((a, b) => score(b) - score(a) || b.at.localeCompare(a.at));
}

/** 보통보다 더(덜) 이긴 판이 우연히 흔들리는 폭을 넘으면 good(bad). 판이 모자라면 few */
export function teamVerdict(t: TeamRecord): 'few' | 'good' | 'even' | 'bad' {
  if (t.games < TEAM_ENOUGH) return 'few';
  const d = t.wins - t.par;
  const luck = Math.max(1, Math.sqrt(t.par * (1 - t.par / t.games)));
  return d >= luck ? 'good' : d <= -luck ? 'bad' : 'even';
}

export function parseTeamLog(v: unknown): TeamLog | null {
  if (!Array.isArray(v)) return null;
  const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
  const seen = new Set<string>();
  const out = (v as Partial<TeamRecord>[]).flatMap((t): TeamRecord[] => {
    if (!t || typeof t.key !== 'string' || typeof t.at !== 'string' || !whole(t.games) || !t.games || !whole(t.wins) || seen.has(t.key) || !unitsOfKey(t.key)) return [];
    seen.add(t.key);
    const recent = (Array.isArray(t.recent) ? t.recent : []).filter((r) => Array.isArray(r) && whole(r[0]) && r[0] <= 6 && (r[1] === 0 || r[1] === 1));
    const par = typeof t.par === 'number' && t.par >= 0 && t.par <= t.games ? cents(t.par) : 0;
    return [{ key: t.key, games: t.games, wins: Math.min(t.games, t.wins), par, recent: recent.slice(0, TEAM_RECENT).map(([r, w]) => [r, w]), at: t.at }];
  });
  return out.length ? out.slice(0, MAX_TEAMS) : null;
}
