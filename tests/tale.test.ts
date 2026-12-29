import { describe, expect, it } from 'vitest';
import { applyAction, botAction, chessman, createGame, MAPS, playerDistance, ROUND_LIMIT, sampleConfig, SIDE_NAMES, type Action, type GameConfig, type GameState } from '../src/rules';
import { gameTale, taleText, trimTale } from '../src/game/tale';
import { personalName } from '../src/game/theme';

const nick = (id: string) => personalName(chessman(id).name);

function game(seed: number, team = false): { config: GameConfig; actions: Action[]; end: GameState } {
  const n = team ? 4 : 2 + (seed % 3);
  const base = { ...sampleConfig(seed, n), map: MAPS[seed % MAPS.length] };
  const config = team ? { ...base, players: base.players.map((p, i) => ({ ...p, alliance: i % 2 })) } : base;
  let s = createGame(config).state;
  const actions: Action[] = [];
  while (s.pending.kind !== 'over') {
    const a = botAction(s);
    actions.push(a);
    s = applyAction(s, a).state;
  }
  return { config, actions, end: s };
}

const games = Array.from({ length: 42 }, (_, i) => game(i + 1, i % 5 === 4));

describe('판 이야기', () => {
  it('판마다 첫머리와 끝이 있고, 이긴 쪽 이름이 나오고, 같은 판이면 같은 글', () => {
    const titles = new Set<string>();
    for (const g of games) {
      const t = gameTale(g.config, g.actions, nick)!;
      titles.add(t.title);
      expect(gameTale(g.config, g.actions, nick)).toEqual(t);
      expect(t.cast.length).toBe(g.config.players.length);
      for (const p of g.config.players) expect(t.beats[0].text).toContain(p.name);
      const last = t.beats.at(-1)!.text;
      if (g.end.forfeit) {
        expect(t.title).toBe('꺼진 등불');
        expect(last).toContain(`${ROUND_LIMIT}바퀴`);
        continue;
      }
      expect(last).toContain(`${g.end.players[g.end.ranking![0]].name}의`);
      expect(last).toContain(`${g.end.turn.number}턴`);
      // 끝에 적은 남은 칸은 진 쪽 가운데 가장 가까웠던 사람
      const win = g.end.players[g.end.ranking![0]].alliance;
      const left = Math.min(...g.end.players.filter((p) => p.alliance !== win).map((p) => playerDistance(g.end, p.id)));
      expect(last).toContain(`${left}칸`);
    }
    expect(titles.size).toBeGreaterThan(5);
  });

  it('차례대로 적고, 누르면 갈 장면이 그 턴의 시작', () => {
    for (const g of games) {
      const starts = new Map<number, number>();
      let s = createGame(g.config).state;
      g.actions.forEach((a, i) => {
        if (!starts.has(s.turn.number)) starts.set(s.turn.number, i);
        s = applyAction(s, a).state;
      });
      let was = -1;
      for (const b of gameTale(g.config, g.actions, nick)!.beats) {
        if (b.at === null) continue;
        expect(b.at).toBeGreaterThanOrEqual(was);
        was = b.at;
        const turn = /^(\d+)턴/.exec(b.text);
        if (turn) expect(b.at, b.text).toBe(starts.get(Number(turn[1])));
      }
    }
  });

  it('한국어로만, 숫자 뒤 조사까지 맞게', () => {
    for (const g of games) {
      const t = gameTale(g.config, g.actions, nick)!;
      const all = `${taleText(t, t.beats)}`;
      expect(all).not.toMatch(/[a-z]|undefined|NaN|Infinity/i);
      expect(all).not.toMatch(/(^|\D)0칸이 한순간|-\d+칸|[036]로 |[1245789]으로 /);
      expect(all).not.toMatch(/[가-힣]의 [가-힣]+의 [가-힣]+의 /);
      for (const b of t.beats) expect(b.text.length, b.text).toBeLessThan(150);
    }
  });

  it('자리가 모자라면 덜 중요한 대목부터 빼고 첫머리와 끝은 남김', () => {
    for (const g of games) {
      const t = gameTale(g.config, g.actions, nick)!;
      let b: typeof t.beats | null = t.beats;
      let last = b;
      while (b) {
        last = b;
        const next = trimTale(b);
        if (next) {
          expect(next.length).toBe(b.length - 1);
          const gone = b.find((x) => !next.includes(x))!;
          expect(gone.weight).toBe(Math.min(...b.map((x) => x.weight)));
        }
        b = next;
      }
      expect(last).toEqual([t.beats[0], t.beats.at(-1)]);
    }
  });

  it('팀전은 편 이름으로, 끝나지 않은 판은 없음', () => {
    for (const g of games) {
      expect(gameTale(g.config, g.actions.slice(0, 5), nick)).toBeNull();
      const t = gameTale(g.config, g.actions, nick)!;
      const team = new Set(g.end.players.map((p) => p.alliance)).size < g.end.players.length;
      for (const n of SIDE_NAMES) expect(t.beats[0].text.includes(n)).toBe(team);
    }
  });
});
