import { describe, expect, it, vi } from 'vitest';
import { CHESSMEN, ITEMS, ROUND_LIMIT, Rng, TILE_HELP, TILE_NAMES, applyAction, attackAttributeBonus, baseMoveDice, botAction, chargeGauge, createGame, currentPlayer, defenseAttributeBonus, gaugePerTile, intellectAttributeBonus, moveAttributeBonus, plainWinChance, rollJailEscape, sampleConfig, type Team } from '../src/rules';

vi.mock('phaser', () => ({ GameObjects: {}, Scene: class {}, default: {} }));
const { QUIZ_CARDS, QUIZ_SIZE, QUIZ_TILES, RULE_QUIZ, makeQuiz, quizGrade } = await import('../src/game/quiz');
const { searchGuide } = await import('../src/game/guideSearch');

const quizzes = Array.from({ length: 400 }, (_, i) => makeQuiz(i + 1));
const all = quizzes.flat();
const answer = (id: string) => RULE_QUIZ.find((q) => q.id === id)!.right;

describe('규칙 퀴즈', () => {
  it('늘 열 문제, 겹치지 않고, 답 넷이 서로 다르며 한국어로만', () => {
    for (const q of quizzes) {
      expect(q).toHaveLength(QUIZ_SIZE);
      expect(new Set(q.map((x) => x.id)).size).toBe(QUIZ_SIZE);
      for (const x of q) {
        expect(new Set(x.options).size, x.ask).toBe(4);
        expect(x.options[x.right]).toBeTruthy();
        expect([x.ask, ...x.options, x.why].join(' ')).not.toMatch(/[A-Za-z]|undefined|NaN/);
        expect(x.options.every((o) => o.length <= 62)).toBe(true);
      }
    }
    expect(makeQuiz(7)).toEqual(makeQuiz(7));
    // 맞는 답의 자리가 한쪽으로 쏠리지 않음
    for (const k of [0, 1, 2, 3]) expect(all.filter((x) => x.right === k).length / all.length).toBeCloseTo(0.25, 1);
    // 모든 문제가 한 번은 나옴
    const ids = new Set(all.map((x) => x.id));
    for (const q of RULE_QUIZ) expect(ids).toContain(q.id);
    for (const t of QUIZ_TILES) expect(ids).toContain(`tile-${t}`);
    for (const c of QUIZ_CARDS) expect(ids).toContain(`card-${c}`);
    for (const x of ['attribute', 'chance', 'result']) expect(ids).toContain(x);
  });

  it('「안내에서 보기」는 언제나 그 내용이 있는 곳을 찾음', () => {
    for (const q of RULE_QUIZ) if (q.find) expect(searchGuide(q.find).some((e) => e.help.includes(q.find!) || e.name.includes(q.find!)), `${q.id}: ${q.find}`).toBe(true);
    for (const t of QUIZ_TILES) expect(searchGuide(TILE_NAMES[t]).some((e) => e.help === TILE_HELP[t])).toBe(true);
    for (const c of QUIZ_CARDS) expect(searchGuide(ITEMS.find((i) => i.id === c)!.name)[0].name).toBe(ITEMS.find((i) => i.id === c)!.name);
    for (const f of ['속성', '주사위 합', '물러나고']) expect(searchGuide(f).some((e) => e.kind === 'rule')).toBe(true);
  });

  it('답이 규칙 엔진과 같음: 이동 주사위 · 감옥 · 게이지 · 속성', () => {
    const [one, two] = [CHESSMEN.find((c) => c.move === 1)!, CHESSMEN.find((c) => c.move === 2)!];
    const team = (...cs: (typeof one)[]): Team => ({ members: cs.map((chessman, i) => ({ chessman, slot: (['attack', 'defense', 'intellect'] as const)[i] })) }) as Team;
    expect(baseMoveDice(team(two))).toEqual({ count: 2, sides: 4 });
    expect(answer('move-two')).toBe('4면체 2개');
    expect(baseMoveDice(team(one, two))).toEqual(baseMoveDice(team(one)));
    const rng = new Rng(3);
    for (let i = 0; i < 200; i++) {
      const { dice, escaped } = rollJailEscape(rng);
      expect(escaped).toBe(dice[0] === dice[1]);
    }
    // 등급이 낮을수록 빠르고, 전용 어빌리티는 일반보다 느림
    const speed = new Map<string, number>(CHESSMEN.map((c) => [c.ability.kind === 'general' ? c.ability.grade : c.ability.kind, gaugePerTile(c)]));
    const grades = ['D', 'C', 'B', 'A', 'unique'].filter((g) => speed.has(g)).map((g) => speed.get(g)!);
    expect(grades.length).toBeGreaterThanOrEqual(3);
    grades.slice(1).forEach((v, i) => expect(v).toBeLessThan(grades[i]));
    expect([chargeGauge(20, one, -3), chargeGauge(20, one, 0)]).toEqual([20, 20]);
    const ups = { 검: ['공격 +2', '성배 체스맨'], 성배: ['지력 +2', '검 체스맨'], 지팡이: ['방어 +2', '원반 체스맨'], 원반: ['이동 +2', '지팡이 체스맨'] } as Record<string, [string, string]>;
    expect([attackAttributeBonus('sword', 'sword'), intellectAttributeBonus('cup', 'cup'), defenseAttributeBonus('wand', 'wand'), moveAttributeBonus('disk', 'disk')]).toEqual([2, 2, 2, 2]);
    for (const x of all.filter((q) => q.id === 'attribute')) {
      const [up, weak] = ups[/「(.+?)」/.exec(x.ask)![1]];
      expect(x.options[x.right]).toBe(x.ask.includes('약해지는') ? weak : up);
    }
  });

  it('셈하는 문제: 확률은 전투 계산과 같고 다른 답과 넉넉히 떨어져 있으며, 결과는 차이 7부터 출발점', () => {
    for (const x of all.filter((q) => q.id === 'chance')) {
      const [a, d] = [...x.ask.matchAll(/(\d)개/g)].map((m) => Number(m[1]));
      const p = plainWinChance(a, 0, d, 0) * 100;
      const v = x.options.map((o) => parseInt(o, 10));
      expect(Math.abs(v[x.right] - p)).toBeLessThanOrEqual(0.5);
      v.forEach((n, i) => i !== x.right && expect(Math.abs(n - p)).toBeGreaterThan(15));
    }
    for (const x of all.filter((q) => q.id === 'result')) {
      const [sum, plus, foe] = [...x.ask.matchAll(/(?:합|지력) (\d+)/g)].map((m) => Number(m[1]));
      const diff = sum + plus - foe;
      expect(diff).toBeGreaterThan(0);
      expect(x.options[x.right]).toBe(diff >= 7 ? '방어한 쪽이 출발점으로 돌아가요' : `방어한 쪽이 ${diff}칸 물러나요`);
    }
  });

  it('실제 판에서도: 카드는 한 차례에 한 장, 전투에서 진 유닛은 차이만큼 밀리고 7부터 출발점, 50바퀴 제한', () => {
    let [used, lost, home] = [0, 0, 0];
    for (let seed = 1; seed <= 25; seed++) {
      let s = createGame(sampleConfig(seed)).state;
      let turn = 0;
      let items = 0;
      while (s.pending.kind !== 'over') {
        const a = botAction(s);
        if (s.turn.number !== turn) [turn, items] = [s.turn.number, 0];
        const mine = s.pending.kind === 'turn' && currentPlayer(s) === s.pending.player;
        if (a.type === 'item' && mine) items++, used++;
        expect(items).toBeLessThanOrEqual(1);
        const r = applyAction(s, a);
        // 진 쪽: 「(18 : 13)」 차이만큼 뒤로, 7부터 출발점 (출발점까지 더 가까우면 거기까지만)
        const res = r.events.find((e) => e.type === 'battle-result' && e.unit);
        const back = r.events.find((e) => e.type === 'retreat');
        const score = res && /(\d+) ?: ?(\d+)/.exec(res.text);
        if (score && back) {
          const diff = Math.abs(Number(score[1]) - Number(score[2]));
          const moved = /(\d+)칸 후퇴/.exec(back.text);
          if (diff >= 7) expect(back.text).toContain('출발점으로'), home++;
          else expect(Number(moved![1])).toBeLessThanOrEqual(diff), Number(moved![1]) === diff && lost++;
        }
        s = r.state;
      }
      expect(s.turn.round).toBeLessThanOrEqual(ROUND_LIMIT + 1);
    }
    expect(used).toBeGreaterThan(20);
    expect(home).toBeGreaterThan(10);
    expect(lost).toBeGreaterThan(10);
  });

  it('많이 맞힐수록 좋은 한마디', () => {
    expect(new Set([0, 5, 8, 10].map(quizGrade)).size).toBe(4);
  });
});
