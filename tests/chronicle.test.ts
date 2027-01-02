import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, mostlyAuto, withHalfOil, CHAPTERS, MAPS, achievements, addGame, chessmanRanking, chronicleEntry, chronicleLine, emptySave, humanWon, luckAverage, mapStats, markChapterSeen, MIN_TURNS_EACH, endedEarly, parseSave, sampleConfig, simulate, MAX_ENTRIES , type Action } from '../src/rules';

const done = (seed: number) => simulate(sampleConfig(seed, 4)).state;

describe('내 연대기 · 등유 지갑', () => {
  it('끝난 판 기록: 순위 순, 사람 표시, 지갑에 들어갈 등유 = 사람 몫 합', () => {
    const s = done(2);
    const e = chronicleEntry(s, [0], '2026-12-13T00:00:00Z');
    expect(e.rows.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    expect(e.rows.filter((r) => r.human)).toHaveLength(1);
    expect(e.oil).toBe(e.rows.find((r) => r.human)!.gp);
    expect(e.turns).toBe(s.turn.number);
  });

  it('판을 더하면 등유·판 수·승리 수가 늘고, 구경 판(사람 없음)은 기록하지 않음', () => {
    let save = emptySave();
    for (let seed = 1; seed <= 6; seed++) {
      const s = done(seed);
      const winner = s.ranking![0];
      save = addGame(save, chronicleEntry(s, [winner], `t${seed}`));
    }
    expect(save.games).toBe(6);
    expect(save.wins).toBe(6);
    expect(save.oil).toBe(save.entries.reduce((t, e) => t + e.oil, 0));
    expect(save.entries[0].at).toBe('t6');
    const watched = addGame(save, chronicleEntry(done(9), [], 'x'));
    expect(watched).toBe(save);
  });

  it('모두가 두 차례씩 두기 전에 끝난 판은 등유 없음, 판 수·승리는 셈 (사용자 결정 2027-01-02)', () => {
    const s = done(2);
    const at = (round: number) => ({ ...s, turn: { ...s.turn, round } });
    expect(MIN_TURNS_EACH).toBe(2);
    const fast = chronicleEntry(at(2), [0], 't');
    expect(fast.oil).toBe(0);
    expect(fast.short).toBe(true);
    const ok = chronicleEntry(at(3), [0], 't');
    expect(ok.oil).toBeGreaterThan(0);
    expect(ok.short).toBeUndefined();
    const save = addGame(emptySave(), fast);
    expect(save.oil).toBe(0);
    expect(save.games).toBe(1);
  });

  it('내 차례를 절반 넘게 자동으로 둔 판은 등유 절반 (사용자 결정 2027-01-02)', () => {
    const config = sampleConfig(2, 4);
    const actions: Action[] = [];
    // 사람(0번)이 자기 차례에 고른 수의 번호를 차례마다 모음
    const turns: number[][] = [];
    const others: number[] = [];
    let s = createGame(config).state;
    for (let last = -1; s.pending.kind !== 'over'; ) {
      if (s.pending.player === 0) {
        if (s.order[s.turn.index] !== 0) others.push(actions.length);
        else {
          if (s.turn.number !== last) turns.push([]);
          last = s.turn.number;
          turns[turns.length - 1].push(actions.length);
        }
      }
      const a = botAction(s);
      actions.push(a);
      s = applyAction(s, a).state;
    }
    expect(turns.length).toBeGreaterThan(3);
    const auto = (n: number) => new Set(turns.slice(0, n).flat());
    const check = (set: Set<number>) => mostlyAuto(config, actions, [0], (i) => set.has(i));
    const limit = Math.floor(turns.length / 2);
    expect(check(new Set())).toBe(false);
    expect(check(auto(limit))).toBe(false);
    expect(check(auto(limit + 1))).toBe(true);
    expect(check(auto(turns.length))).toBe(true);
    // 차례마다 하나라도 직접 골랐으면 직접 둔 판, 남의 차례에 고른 것은 세지 않음
    const long = turns.filter((x) => x.length > 1);
    if (long.length > turns.length / 2) expect(check(new Set(turns.flatMap((x) => x.slice(1))))).toBe(false);
    expect(check(new Set(others))).toBe(false);

    const full = chronicleEntry(s, [0], 't');
    const half = withHalfOil(full);
    expect(half.oil).toBe(Math.ceil(full.oil / 2));
    expect(half.half).toBe(true);
    expect(half.rows.find((r) => r.human)!.gp).toBe(half.oil);
    expect(half.rows.filter((r) => !r.human)).toEqual(full.rows.filter((r) => !r.human));
    const save = addGame(emptySave(), half);
    expect(save.oil).toBe(half.oil);
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    // 본디 받을 것이 없던 판은 그대로
    const none = { ...full, oil: 0, short: true };
    expect(withHalfOil(none)).toBe(none);
  });

  it('보통으로 둔 판은 거의 모두 등유를 받음: 맵마다 네 명 판', () => {
    for (const m of MAPS) {
      let early = 0;
      for (let seed = 1; seed <= 12; seed++) if (endedEarly(simulate({ ...sampleConfig(seed, 4), map: m }).state)) early++;
      expect(early, m.name).toBeLessThanOrEqual(2);
    }
  });

  it('기록은 최근 50판까지만, 판 수·승리 수는 계속 셈', () => {
    let save = emptySave();
    const e = chronicleEntry(done(1), [1], 't');
    for (let i = 0; i < MAX_ENTRIES + 5; i++) save = addGame(save, e);
    expect(save.entries).toHaveLength(MAX_ENTRIES);
    expect(save.games).toBe(MAX_ENTRIES + 5);
    expect(mapStats(save).get(e.mapId)!.games).toBe(MAX_ENTRIES);
  });

  it('맵별 최단 승리 턴은 이긴 판만 셈', () => {
    const base = chronicleEntry(done(1), [1], 't');
    const win = { ...base, rows: base.rows.map((r, i) => ({ ...r, human: i === 0 })) };
    const lose = { ...base, rows: base.rows.map((r, i) => ({ ...r, human: i === 1 })) };
    let save = emptySave();
    save = addGame(save, { ...win, turns: 30 });
    save = addGame(save, { ...lose, turns: 12 });
    save = addGame(save, { ...win, turns: 22 });
    save = addGame(save, { ...win, turns: 18, forfeit: true });
    const v = mapStats(save).get(base.mapId)!;
    expect(v.games).toBe(4);
    expect(v.wins).toBe(2);
    expect(v.best).toBe(22);
    expect(mapStats(addGame(emptySave(), { ...lose, turns: 9 })).get(base.mapId)!.best).toBeUndefined();
  });

  it('팀전은 사람의 편이 이기면 승리', () => {
    const e = chronicleEntry(done(3), [], 't');
    const team = { ...e, team: true, rows: e.rows.map((r, i) => ({ ...r, side: i % 2, human: i === 2 })) };
    expect(humanWon(team)).toBe(true);
    expect(chronicleLine(team, ['붉은 편', '푸른 편'])).toBe(`붉은 편 ${e.rows[0].name}, ${e.turns}턴 만에 첫 등불을 밝혔다`);
  });

  it('저장 글이 깨졌거나 다른 모양이면 빈 기록, 맞으면 그대로', () => {
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave('{깨짐')).toEqual(emptySave());
    expect(parseSave('{"version":2}')).toEqual(emptySave());
    const save = addGame(emptySave(), chronicleEntry(done(4), [0], 't'));
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    expect(parseSave(JSON.stringify({ ...save, oil: -5 })).oil).toBe(0);
  });

  it('장 첫머리: 맵 6곳 모두 1~6장, 본 맵은 한 번만 표시', () => {
    expect(MAPS.map((m) => CHAPTERS[m.id]?.no).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (const m of MAPS) expect(CHAPTERS[m.id].lines.every((l) => l.length > 0)).toBe(true);
    const a = markChapterSeen(emptySave(), 'ring-woods');
    expect(markChapterSeen(a, 'ring-woods')).toBe(a);
    expect(a.seenChapters).toEqual(['ring-woods']);
  });
});

describe('소환사 이름 · 프롤로그', () => {
  it('이름 다듬기: 공백·제어 문자 빼고 8자까지, 빈 이름은 null', async () => {
    const { cleanName, withName, emptySave, parseSave, PROLOGUE } = await import('../src/rules');
    expect(cleanName('  하 늘  ')).toBe('하 늘');
    expect(cleanName('가나다라마바사아자차')).toBe('가나다라마바사아');
    expect(cleanName('<b>\u0007')).toBe('b');
    expect(cleanName('   ')).toBeNull();
    const a = withName(emptySave(), '  미루 ');
    expect(a).toMatchObject({ name: '미루', prologueSeen: true });
    expect(withName(a, '   ').name).toBe('미루');
    expect(parseSave(JSON.stringify(a))).toEqual(a);
    expect(parseSave(JSON.stringify({ ...emptySave(), name: 123 })).name).toBe('');
    expect(PROLOGUE).toHaveLength(4);
  });
});

describe('전투 제목줄 연대기 문장', () => {
  it('받침에 맞는 조사', async () => {
    const { battleLine, josa } = await import('../src/rules');
    expect(josa('로칸', '이', '가')).toBe('로칸이');
    expect(josa('세린 팀', '과', '와')).toBe('세린 팀과');
    expect(josa('아린', '과', '와')).toBe('아린과');
    expect(josa('비비안 루시', '과', '와')).toBe('비비안 루시와');
    expect(battleLine(4, '아린 로칸', '보람 바르도스')).toBe('등불 전쟁 4년, 아린 로칸이 보람 바르도스와 맞섰다');
    expect(battleLine(12, '도윤 니아', '그림자 군단 늪지기', true)).toBe('무조건 전투 · 등불 전쟁 12년, 도윤 니아가 그림자 군단 늪지기와 맞섰다');
  });
});

describe('기사단 고르기', () => {
  it('0~3만 저장, 예전 저장에는 없음', async () => {
    const { emptySave, parseSave, withOrder, ORDERS } = await import('../src/rules');
    expect(ORDERS.map((o) => o.name)).toEqual(['진홍 칼날단', '청람 성배단', '녹철 지팡이단', '황금 원반단']);
    expect(emptySave().order).toBeNull();
    const s = withOrder(emptySave(), 2);
    expect(parseSave(JSON.stringify(s)).order).toBe(2);
    expect(withOrder(s, 7).order).toBeNull();
    expect(parseSave(JSON.stringify({ ...emptySave(), order: 'x' })).order).toBeNull();
    const old = { ...emptySave() } as Record<string, unknown>;
    delete old.order;
    expect(parseSave(JSON.stringify(old)).order).toBeNull();
  });
});

describe('체스맨별 전적', () => {
  it('사람이 낸 체스맨마다 판 수·승리를 쌓고, 저장 글을 거쳐도 남음', () => {
    let save = emptySave();
    const s1 = done(2);
    const s2 = done(5);
    const e1 = chronicleEntry(s1, [0], 'a');
    const e2 = chronicleEntry(s2, [0], 'b');
    const mine1 = s1.units.filter((u) => u.owner === 0).flatMap((u) => u.members.map((m) => m.chessman));
    expect(e1.chessmen!.sort()).toEqual([...new Set(mine1)].sort());
    save = addGame(addGame(save, e1), e2);
    const back = parseSave(JSON.stringify(save));
    expect(back.chessmen).toEqual(save.chessmen);
    for (const id of e1.chessmen!) {
      const st = back.chessmen[id];
      expect(st.games).toBe(1 + (e2.chessmen!.includes(id) ? 1 : 0));
      expect(st.wins).toBeLessThanOrEqual(st.games);
    }
    const ranked = chessmanRanking(back);
    expect(ranked[0].stat.games).toBeGreaterThanOrEqual(ranked[ranked.length - 1].stat.games);
  });

  it('예전 저장(전적 없음)이나 깨진 값은 빈 전적으로', () => {
    expect(parseSave(JSON.stringify({ version: 1, oil: 3 })).chessmen).toEqual({});
    expect(parseSave(JSON.stringify({ version: 1, chessmen: { x: { games: -1 }, y: 'z', w: { games: 2, wins: 9 } } })).chessmen).toEqual({ w: { games: 2, wins: 2 } });
  });

  it('구경 판(사람 없음)은 전적에 안 들어감', () => {
    expect(addGame(emptySave(), chronicleEntry(done(9), [], 'x')).chessmen).toEqual({});
  });
});

describe('칭호', () => {
  it('빈 기록은 모두 0, 판을 이기면 첫 등불', async () => {
    const { achievements, MAPS: maps } = await import('../src/rules');
    const ids = maps.map((m) => m.id);
    const empty = achievements(emptySave(), ids);
    // 명부 수집가는 처음 받는 기본 카드만큼 시작함
    expect(empty.filter((a) => a.id !== 'collector').every((a) => a.now === 0)).toBe(true);
    let save = emptySave();
    for (let seed = 1; seed <= 6; seed++) {
      const s = done(seed);
      save = addGame(save, chronicleEntry(s, [s.ranking![0]], `t${seed}`));
    }
    const got = achievements(save, ids);
    const first = got.find((a) => a.id === 'first-light')!;
    expect(first.now).toBe(1);
    expect(got.find((a) => a.id === 'ten-marches')!.now).toBe(6);
    expect(got.every((a) => a.now <= a.goal)).toBe(true);
  });

  it('온라인 판은 기록에 표시되고, 이기면 「먼 곳의 등불」 업적', () => {
    const s = simulate(sampleConfig(3, 4)).state;
    const winner = s.players.findIndex((_, i) => chronicleEntry(s, [i], 'x').rows[0].human);
    const e = chronicleEntry(s, [winner], '2026-12-15T00:00:00Z', true);
    expect(e.online).toBe(true);
    expect(chronicleEntry(s, [winner], 'y').online).toBeUndefined();
    const save = parseSave(JSON.stringify(addGame(emptySave(), e)));
    expect(save.entries[0].online).toBe(true);
    expect(achievements(save, MAPS.map((m) => m.id)).find((a) => a.id === 'far-light')!.now).toBe(1);
  });

  it('봇 실력이 기록되고, 어려운 봇을 이기면 「강적 사냥꾼」', () => {
    const s = simulate(sampleConfig(3, 4)).state;
    const winner = s.players.findIndex((_, i) => chronicleEntry(s, [i], 'x').rows[0].human);
    const loser = (winner + 1) % 4;
    const ids = MAPS.map((m) => m.id);
    const hard = chronicleEntry(s, [winner], 'a', false, [], 'hard');
    expect(hard.bot).toBe('hard');
    expect(chronicleEntry(s, [winner], 'a', false, [], 'normal').bot).toBeUndefined();
    expect(chronicleEntry(s, [winner], 'a', true, [], 'hard').bot).toBeUndefined();
    expect(chronicleEntry(s, [0, 1, 2, 3], 'a', false, [], 'hard').bot).toBeUndefined();
    const slay = (e: ReturnType<typeof chronicleEntry>) => achievements(parseSave(JSON.stringify(addGame(emptySave(), e))), ids).find((a) => a.id === 'giant-slayer')!.now;
    expect(slay(hard)).toBe(1);
    expect(slay(chronicleEntry(s, [loser], 'a', false, [], 'hard'))).toBe(0);
    expect(slay(chronicleEntry(s, [winner], 'a', false, [], 'easy'))).toBe(0);
  });

  it('새로 이룬 칭호만 알림, 오늘의 도전 7일 연속', async () => {
    const { newAchievements, addDaily } = await import('../src/rules');
    const ids = MAPS.map((m) => m.id);
    const s = simulate(sampleConfig(3, 4)).state;
    const winner = s.players.findIndex((_, i) => chronicleEntry(s, [i], 'x').rows[0].human);
    const one = addGame(emptySave(), chronicleEntry(s, [winner], 'a'));
    expect(newAchievements(emptySave(), one, ids).map((a) => a.id)).toContain('first-light');
    const two = addGame(one, chronicleEntry(s, [winner], 'b'));
    expect(newAchievements(one, two, ids).map((a) => a.id)).not.toContain('first-light');
    let daily = addDaily(null, '2026-12-01', 2, 20);
    for (let d = 2; d <= 6; d++) daily = addDaily(daily, `2026-12-0${d}`, 2, 20);
    const six = { ...two, daily };
    const seven = { ...two, daily: addDaily(daily, '2026-12-07', 2, 20) };
    expect(achievements(six, ids).find((a) => a.id === 'unfading')!.now).toBe(6);
    expect(newAchievements(six, seven, ids).map((a) => a.id)).toEqual(['unfading']);
  });
});

describe('주사위 운 평균', () => {
  it('운이 적힌 판만 평균내고, 없으면 null', () => {
    const e = chronicleEntry(done(3), [0], '2026-12-17T00:00:00Z');
    expect(luckAverage(addGame(emptySave(), e))).toBeNull();
    let save = addGame(emptySave(), { ...e, luck: 70 });
    save = addGame(save, { ...e, luck: 41 });
    save = addGame(save, e);
    save = addGame(save, { ...e, luck: 999 });
    expect(luckAverage(save)).toEqual({ avg: 56, games: 2 });
    expect(luckAverage(parseSave(JSON.stringify(save)))).toEqual({ avg: 56, games: 2 });
  });
});

describe('명부 수집가', () => {
  it('카드를 가진 체스맨 종류 수로 셈', async () => {
    const { COLLECTOR_GOAL, ownedKinds } = await import('../src/rules');
    const ids = MAPS.map((m) => m.id);
    const save = { ...emptySave(), cards: { a: 1, b: 0, c: 3 } };
    expect(ownedKinds(save)).toBe(2);
    const many = { ...emptySave(), cards: Object.fromEntries(Array.from({ length: COLLECTOR_GOAL + 3 }, (_, i) => [`x${i}`, 1])) };
    const f = achievements(many, ids).find((a) => a.id === 'collector')!;
    expect(f.now).toBe(COLLECTOR_GOAL);
    expect(achievements(save, ids).find((a) => a.id === 'collector')!.now).toBe(2);
  });
});
