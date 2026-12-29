import { describe, expect, it } from 'vitest';
import { applyAction, botAction, chessman, createGame, currentPlayer, sampleConfig, unitById, unitDistance, unitsOf, type GameState, type UnitState } from '../src/rules';
import { headline, justArrived, recap, runSteps, type RecapStep } from '../src/game/recap';

const nick = (id: string) => chessman(id).name.split(' ').at(-1)!;
const short = (u: UnitState) => `${nick(u.members[0].chessman)}${u.members.length > 1 ? ' 팀' : ''}`;

/** 봇끼리 한 판을 두며, 차례가 막 넘어온 때마다 부름 */
function eachArrival(seed: number, players: number, visit: (steps: RecapStep[], s: GameState, me: number) => void): void {
  let s = createGame(sampleConfig(seed, players)).state;
  const steps: RecapStep[] = [];
  for (let i = 0; i < 3000 && s.pending.kind !== 'over'; i++) {
    if (s.pending.kind === 'turn' && justArrived(steps)) visit(steps, s, s.pending.player);
    const action = botAction(s);
    const r = applyAction(s, action);
    steps.push({ before: s, action, after: r.state, events: r.events });
    s = r.state;
  }
}

/** 내 지난 차례가 끝난 뒤의 걸음들 (시험용으로 따로 셈) */
function sinceMine(steps: RecapStep[], me: number): RecapStep[] {
  let from = steps.length;
  while (from > 0 && currentPlayer(steps[from - 1].before) !== me) from--;
  return steps.slice(from);
}

describe('그동안 있었던 일', () => {
  it('여러 판의 모든 차례에서: 내가 당한 싸움은 빠짐없이, 글은 한국어로', () => {
    const seen = new Set<string>();
    let arrivals = 0;
    for (let seed = 1; seed <= 30; seed++)
      eachArrival(seed, seed % 2 ? 4 : 2, (steps, s, me) => {
        arrivals++;
        const lines = recap(steps, me, short, nick);
        const span = sinceMine(steps, me);
        for (const l of lines) expect(l.text).not.toMatch(/[A-Za-z]|undefined|NaN/);
        // 내 유닛이 공격받은 전투 수 = 싸움 줄 수
        const attacked = span.flatMap((x) => x.events.filter((e) => e.type === 'battle-start' && e.target?.kind === 'unit' && unitById(x.before, e.target.id).owner === me)).length;
        const fights = lines.filter((l) => l.mine && /막아 냈어요|져서|함께 출발점|무효/.test(l.text));
        expect(fights).toHaveLength(attacked);
        // 그사이 내 말이 밀려났으면 지금 남은 칸이 적혀 있음
        for (const u of unitsOf(s, me)) {
          const old = span[0].before.units.find((x) => x.id === u.id);
          const [d0, d1] = [old ? unitDistance(span[0].before, old) : null, unitDistance(s, u)];
          if (d0 !== null && d0 !== d1) expect(lines.some((l) => l.mine && l.tone === 'bad' && l.text.includes(`→ ${d1}칸`))).toBe(true);
        }
        // 움직인 다른 사람은 한 줄씩, 나는 다른 사람 줄에 없음
        for (const p of s.players) {
          const moved = p.id !== me && unitsOf(s, p.id).some((u) => { const o = span[0].before.units.find((x) => x.id === u.id); return !!o && unitDistance(span[0].before, o) !== unitDistance(s, u); });
          const own = lines.filter((l) => !l.mine && l.player === p.id).length;
          if (p.id === me) expect(own).toBe(0);
          else expect(own).toBeLessThanOrEqual(1);
          if (moved) expect(own).toBe(1);
        }
        const top = headline(lines);
        if (lines.length) expect(lines).toContain(top);
        if (lines.some((l) => l.tone === 'bad')) expect(top!.tone).toBe('bad');
        for (const l of lines) for (const k of ['막아 냈어요', '밀려났어요', '져서 출발점', '게이지가 깎', '반으로', '무효', '에게 이김', '에게 짐', '수문장을 쓰러뜨림', '수문장에게 짐', '감옥', '맵 속성', '어빌리티', '「']) if (l.text.includes(k)) seen.add(k);
      });
    expect(arrivals).toBeGreaterThan(500);
    // 갈래마다 한 번은 나와야 시험한 것
    for (const k of ['막아 냈어요', '밀려났어요', '져서 출발점', '에게 이김', '에게 짐', '감옥', '맵 속성', '어빌리티', '「']) expect(seen).toContain(k);
  });

  it('이어 하기: 행동만 다시 돌려도 같은 줄, 차례 도중이면 막 온 것이 아님', () => {
    const start = createGame(sampleConfig(7, 4)).state;
    let s = start;
    const steps: RecapStep[] = [];
    for (let i = 0; i < 60 && s.pending.kind !== 'over'; i++) {
      const action = botAction(s);
      const r = applyAction(s, action);
      steps.push({ before: s, action, after: r.state, events: r.events });
      s = r.state;
      const again = runSteps(start, steps.map((x) => x.action));
      expect(again.state).toEqual(s);
      expect(justArrived(again.steps)).toBe(steps.at(-1)!.before.turn.number !== s.turn.number);
      if (i % 10 === 0 && s.pending.kind === 'turn') expect(recap(again.steps, s.pending.player, short, nick)).toEqual(recap(steps, s.pending.player, short, nick));
    }
    expect(justArrived([])).toBe(false);
    expect(recap([], 0, short, nick)).toEqual([]);
    expect(headline([])).toBeNull();
  });

  it('싸움 다시 보기: 싸움이 적힌 줄에만 그 싸움의 걸음이 있고, 다가옴 → 싸움 → 결과 → 밀려남만 남음', () => {
    let [clips, arrived, pushed] = [0, 0, 0];
    for (let seed = 1; seed <= 20; seed++)
      eachArrival(seed, seed % 2 ? 4 : 3, (steps, _s, me) => {
        for (const l of recap(steps, me, short, nick)) {
          const fought = /막아 냈어요|져서|함께 출발점|무효|에게 이김|에게 짐|쓰러뜨림|결사 돌격/.test(l.text);
          expect(l.clips.length > 0, l.text).toBe(fought);
          if (l.mine) expect(l.clips.length).toBeLessThanOrEqual(1);
          for (const clip of l.clips) {
            clips++;
            const events = clip.flatMap((x) => x.events);
            const start = events.findIndex((e) => e.type === 'battle-start');
            const end = events.findIndex((e) => e.type === 'battle-result');
            expect(events.filter((e) => e.type === 'battle-start')).toHaveLength(1);
            expect(end).toBeGreaterThan(start);
            for (const e of events.slice(0, start)) expect([e.type === 'move' || e.type === 'warp', e.unit]).toEqual([true, events[start].unit]);
            for (const e of events.slice(start + 1, end)) expect(['battle-roll', 'card', 'gauge', 'retreat', 'ability', 'item', 'setup']).toContain(e.type);
            for (const e of events.slice(end + 1)) expect(['retreat', 'gauge', 'merge']).toContain(e.type);
            if (start > 0) arrived++;
            if (events.slice(end + 1).some((e) => e.type === 'retreat')) pushed++;
            // 걸음은 판에서 있던 그대로 이어짐, 원래 걸음은 바뀌지 않음
            const at = steps.findIndex((x) => x.before === clip[0].before);
            clip.forEach((x, k) => expect([x.before, x.after]).toEqual([steps[at + k].before, steps[at + k].after]));
            expect(steps[at].events.length).toBeGreaterThanOrEqual(clip[0].events.length);
          }
        }
      });
    expect(clips).toBeGreaterThan(50);
    expect(arrived).toBeGreaterThan(0);
    expect(pushed).toBeGreaterThan(10);
  });
});
