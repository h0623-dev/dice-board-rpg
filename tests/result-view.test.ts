import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM, Rng, applyAction, autoFormation, botAction, createGame, gameResult, roomConfig, type GameState, type Seat } from '../src/rules';
import { resultCard } from '../src/game/resultView';

function played(mode: 'solo' | '2v2', seed: number): GameState {
  const rng = new Rng(seed);
  const seats: Seat[] = ['아린', '보람', '세온', '도윤'].map((name, i) => ({ kind: 'bot', name, units: autoFormation(rng, null), side: i % 2 }));
  let s = createGame(roomConfig({ ...DEFAULT_ROOM, mode }, seats, seed).config).state;
  while (s.pending.kind !== 'over') s = applyAction(s, botAction(s)).state;
  return s;
}
const AT = '2026-12-28T03:00:00.000Z';

describe('결과 그림', () => {
  const s = played('solo', 11);
  const rows = gameResult(s);

  it('이긴 사람: 1위, 기사단 이름, 몇 턴 만에', () => {
    const c = resultCard(s, new Set([rows[0].player]), AT, '진홍 칼날단');
    expect(c).toMatchObject({ big: '1위', won: true, name: `진홍 칼날단 ${rows[0].name}`, line: `${s.turn.number}턴 만에 첫 등불을 밝혔다`, date: '2026년 12월 28일' });
    expect(c.hero).not.toBeNull();
    expect(c.rows.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    expect(c.rows[0]).toMatchObject({ mine: true, won: true, goal: '도착' });
    for (const r of c.rows.slice(1)) expect(r).toMatchObject({ mine: false, won: false });
    for (const r of c.rows) expect(r.chessmen.length).toBeGreaterThan(0);
  });

  it('진 사람: 내 순위와 이긴 사람 이름. 한 기기에 여럿이면 가장 앞선 사람이 주인공', () => {
    const c = resultCard(s, new Set([rows[3].player, rows[1].player]), AT);
    expect(c).toMatchObject({ big: '2위', won: false, name: rows[1].name });
    expect(c.line).toContain(`${rows[0].name}의 등불`);
    expect(c.rows.filter((r) => r.mine)).toHaveLength(2);
  });

  it('구경한 판은 1위가 주인공이고 기사단 이름을 붙이지 않음', () => {
    expect(resultCard(s, new Set(), AT, '진홍 칼날단')).toMatchObject({ big: '1위', name: rows[0].name });
  });

  it('팀전은 승리·패배, 이긴 편 모두 금빛', () => {
    const t = played('2v2', 5);
    const r = gameResult(t);
    const win = resultCard(t, new Set([r[0].player]), AT);
    expect(win).toMatchObject({ big: '승리', won: true });
    expect(win.rows.filter((x) => x.won)).toHaveLength(2);
    const loser = r.find((x) => x.alliance !== r[0].alliance)!;
    expect(resultCard(t, new Set([loser.player]), AT)).toMatchObject({ big: '패배', won: false });
  });

  it('시간 초과 판은 아무도 이기지 않음', () => {
    const c = resultCard({ ...s, forfeit: true }, new Set([rows[0].player]), AT);
    expect(c).toMatchObject({ big: '시간 초과', won: false });
    expect(c.rows.every((r) => !r.won)).toBe(true);
  });
});
