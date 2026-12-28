import { describe, expect, it } from 'vitest';
import {
  GATE_CORRIDOR,
  RING_WOODS,
  Rng,
  applyAction,
  botAction,
  combatantForUnit,
  createGame,
  distanceToGoal,
  effectiveChessman,
  formatGame,
  legalActions,
  moveDiceFor,
  effectiveTeam,
  moveOptionsForUnit,
  placementTiles,
  sampleConfig,
  simulate,
  tilesAhead,
  validateMap,
  type Action,
  type GameEvent,
  type GameState,
  type MapDef,
  type TileDef,
  type TileKind,
  type UnitConfig,
} from '../src/rules';

// ─── 도우미 ───────────────────────────────────────────

/** 일직선 맵: kinds[0]은 start, 마지막은 goal. warps: 칸 번호 → 도착 칸 번호 */
function line(kinds: TileKind[], warps: Record<number, number> = {}, keepers: { at: number; keeper: string }[] = []): MapDef {
  return {
    id: 'test-line',
    name: '테스트',
    baseGp: 0,
    attribute: 'none',
    start: 't0',
    keepers: keepers.map((k) => ({ tile: `t${k.at}`, keeper: k.keeper })),
    tiles: kinds.map(
      (kind, i): TileDef => ({
        id: `t${i}`,
        kind,
        next: i < kinds.length - 1 ? [`t${i + 1}`] : [],
        pos: [i, 0],
        ...(warps[i] !== undefined ? { warpTo: `t${warps[i]}` } : {}),
      }),
    ),
  };
}

const empties = (n: number): TileKind[] => ['start', ...Array<TileKind>(n).fill('empty'), 'goal'];
const solo = (id: string): UnitConfig => ({ members: [{ chessman: id, slot: 'attack' }] });

/** 시작 손패 0장, 선 굴림을 정해 P0부터 시작 */
function newGame(map: MapDef, units: UnitConfig[][] = [[solo('ragen')], [solo('belk')]]): GameState {
  const rigged = units.map((_, i) => 6 - i);
  return createGame({ seed: 1, map, players: units.map((u, i) => ({ name: `P${i}`, units: u })), startHand: 0, rigged }).state;
}

/** 행동을 적용. rig는 그 행동에서 쓸 난수 */
function play(s: GameState, a: Action, rig: number[] = []): { s: GameState; ev: GameEvent[] } {
  s.rigged.push(...rig);
  const r = applyAction(s, a);
  return { s: r.state, ev: r.events };
}

const roll = (s: GameState, unit: string, rig: number[]) => play(s, { type: 'roll', unit }, rig).s;

function place(s: GameState, unit: string, tile: number): void {
  const u = s.units.find((x) => x.id === unit)!;
  u.tile = `t${tile}`;
  u.trail = Array.from({ length: tile + 1 }, (_, i) => `t${i}`);
}

const unit = (s: GameState, id: string) => s.units.find((u) => u.id === id)!;
const texts = (ev: GameEvent[]) => ev.map((e) => e.text).join('\n');

// ─── 맵 ───────────────────────────────────────────────

describe('맵', () => {
  it('관문 회랑 데이터에 오류가 없고 짧은 길 40칸이다', () => {
    expect(validateMap(GATE_CORRIDOR)).toEqual([]);
    expect(distanceToGoal(GATE_CORRIDOR, 'c00')).toBe(39);
    expect(distanceToGoal(GATE_CORRIDOR, 'l10')).toBe(31);
    expect(tilesAhead(GATE_CORRIDOR, 'c08', 2)).toEqual(['c09', 'u10', 'l10']);
  });

  it('세 고리 숲길: 오류 없음, 짧은 길 41칸, 고리 3개가 갈라졌다 다시 만난다', () => {
    expect(validateMap(RING_WOODS)).toEqual([]);
    expect(distanceToGoal(RING_WOODS, 'c00')).toBe(41);
    // 고리마다 갈림길 1곳, 두 갈래는 같은 칸(c10·c20·c31)에서 합류
    const forks = RING_WOODS.tiles.filter((x) => x.next.length > 1).map((x) => x.id);
    expect(forks).toEqual(['c02', 'c14', 'c26']);
    for (const [fork, join] of [['c02', 'c10'], ['c14', 'c20'], ['c26', 'c31']]) {
      const [a, b] = RING_WOODS.tiles.find((x) => x.id === fork)!.next;
      expect(tilesAhead(RING_WOODS, a, 14)).toContain(join);
      expect(tilesAhead(RING_WOODS, b, 14)).toContain(join);
    }
    // 긴 길이 짧은 길보다 길다
    expect(distanceToGoal(RING_WOODS, 'aw01')).toBeGreaterThan(distanceToGoal(RING_WOODS, 'c03'));
    expect(distanceToGoal(RING_WOODS, 'cn01')).toBeGreaterThan(distanceToGoal(RING_WOODS, 'c27'));
    // 이웃한 칸끼리 간격이 고르다 (발판이 겹치거나 벌어지지 않게): 관문 이동은 빼고 0.8~1.2칸
    const at = new Map(RING_WOODS.tiles.map((x) => [x.id, x.pos]));
    for (const x of RING_WOODS.tiles) {
      for (const n of x.next) {
        const [p, q] = [x.pos, at.get(n)!];
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        expect(d, `${x.id}→${n}`).toBeGreaterThan(0.8);
        expect(d, `${x.id}→${n}`).toBeLessThan(1.25);
      }
    }
  });

  it('짝이 안 맞는 관문, 막다른 칸을 잡아낸다', () => {
    const bad = line(['start', 'gate-green', 'empty', 'gate-green', 'goal'], { 1: 3, 3: 2 });
    expect(validateMap(bad).some((e) => e.includes('짝'))).toBe(true);
    const dead = line(['start', 'empty', 'goal']);
    dead.tiles[1].next = [];
    expect(validateMap(dead).some((e) => e.includes('막다른'))).toBe(true);
  });
});

// ─── 시작 ─────────────────────────────────────────────

describe('시작', () => {
  it('선 굴림이 높은 순, 같은 눈은 다시 굴린다', () => {
    const players = [0, 1, 2].map((i) => ({ name: `P${i}`, units: [solo(['ragen', 'belk', 'toan'][i])] }));
    const { state } = createGame({ seed: 1, map: line(empties(5)), players, startHand: 0, rigged: [4, 4, 6, 1, 3] });
    // P2가 6으로 1등, P0·P1이 4로 같아 다시 굴려 P1(3) > P0(1)
    expect(state.order).toEqual([2, 1, 0]);
    expect(state.pending).toEqual({ kind: 'turn', player: 2 });
  });

  it('시작 카드 3장, 모든 유닛이 출발 칸에서 시작', () => {
    const { state } = createGame(sampleConfig(3));
    expect(state.players.every((p) => p.hand.length === 3)).toBe(true);
    expect(state.units.every((u) => u.tile === 'c00' && u.trail.length === 1)).toBe(true);
    expect(state.units.flatMap((u) => u.members).every((m) => m.gauge === 0)).toBe(true);
  });

  it('잘못된 편성은 거부한다', () => {
    const map = line(empties(3));
    const tooMany = [solo('ragen'), solo('belk'), solo('toan'), solo('kay'), solo('escar')];
    expect(() => createGame({ seed: 1, map, players: [{ name: 'A', units: tooMany }, { name: 'B', units: [solo('belk')] }] })).toThrow('최대 4장');
    expect(() => createGame({ seed: 1, map, players: [{ name: 'A', units: [solo('bardos')] }, { name: 'B', units: [solo('belk')] }], summonCap: 150 })).toThrow('상한');
    expect(() => createGame({ seed: 1, map, players: [{ name: 'A', units: [solo('ragen')] }] })).toThrow('2~6명');
  });
});

// ─── 이동 ─────────────────────────────────────────────

describe('이동', () => {
  it('주사위만큼 전진하고 칸당 게이지가 찬다, 턴이 넘어간다', () => {
    const s = roll(newGame(line(empties(8))), 'p0u0', [3]);
    expect(unit(s, 'p0u0').tile).toBe('t3');
    expect(unit(s, 'p0u0').members[0].gauge).toBe(21); // 일반 B = 칸당 7
    expect(s.pending).toEqual({ kind: 'turn', player: 1 });
  });

  it('갈림길에서 멈춰 길을 고르게 한다', () => {
    const map = line(empties(6));
    map.tiles[2].next = ['t3', 'b3'];
    map.tiles.push({ id: 'b3', kind: 'empty', next: ['t5'], pos: [3, 1] });
    let s = roll(newGame(map), 'p0u0', [4]);
    expect(s.pending).toEqual({ kind: 'branch', player: 0, unit: 'p0u0', options: ['t3', 'b3'] });
    expect(legalActions(s)).toEqual([
      { type: 'branch', tile: 't3' },
      { type: 'branch', tile: 'b3' },
    ]);
    s = play(s, { type: 'branch', tile: 'b3' }).s;
    expect(unit(s, 'p0u0').trail).toEqual(['t0', 't1', 't2', 'b3', 't5']);
    expect(s.pending).toEqual({ kind: 'turn', player: 1 });
  });

  it('도착 칸에 닿으면 남은 칸이 있어도 멈추고 즉시 승리', () => {
    const s = roll(newGame(line(empties(2))), 'p0u0', [6]);
    expect(unit(s, 'p0u0').tile).toBe('t3');
    expect(s.winner).toBe(0);
    expect(s.ranking).toEqual([0, 1]);
    expect(legalActions(s)).toEqual([]);
    expect(() => applyAction(s, { type: 'roll', unit: 'p1u0' })).toThrow('끝난 게임');
  });

  it('질주 칸은 더 전진하고 그만큼 게이지도 찬다', () => {
    const s = roll(newGame(line(['start', 'empty', 'dash3', 'empty', 'empty', 'empty', 'empty', 'goal'])), 'p0u0', [2]);
    expect(unit(s, 'p0u0').tile).toBe('t5');
    expect(unit(s, 'p0u0').members[0].gauge).toBe(35);
  });

  it('관문은 짝 칸으로 보내고, 도착 칸 효과는 없다', () => {
    const blue = roll(newGame(line(['start', 'empty', 'gate-blue', 'empty', 'empty', 'jail', 'empty', 'goal'], { 2: 5 })), 'p0u0', [2]);
    expect(unit(blue, 'p0u0').tile).toBe('t5');
    expect(unit(blue, 'p0u0').jail).toBe(0);
    const green = roll(newGame(line(['start', 'empty', 'gate-green', 'empty', 'empty', 'gate-green', 'empty', 'goal'], { 2: 5, 5: 2 })), 'p0u0', [5]);
    expect(unit(green, 'p0u0').tile).toBe('t2'); // 앞쪽 관문에 멈추면 뒤로 돌아감
  });

  it('이동 주사위 이벤트에 면 수가 실림 (이동 1 → 6면체 1개, 이동 2 → 4면체 2개)', () => {
    const one = play(newGame(line(['start', ...Array<TileKind>(8).fill('empty'), 'goal'])), { type: 'roll', unit: 'p0u0' }, [3]).ev.find((e) => e.type === 'move-roll')!;
    expect(one).toMatchObject({ dice: [3], sides: 6, steps: 3 });
    const two = play(newGame(line(['start', ...Array<TileKind>(8).fill('empty'), 'goal']), [[solo('kay')], [solo('belk')]]), { type: 'roll', unit: 'p0u0' }, [2, 4]).ev.find((e) => e.type === 'move-roll')!;
    expect(two).toMatchObject({ dice: [2, 4], sides: 4, steps: 6 });
  });

  it('감옥: 3턴 갇히고, 같은 눈 2개면 탈출해 바로 이동', () => {
    let s = roll(newGame(line(['start', 'empty', 'jail', ...Array<TileKind>(6).fill('empty'), 'goal'])), 'p0u0', [2]);
    expect(unit(s, 'p0u0').jail).toBe(3);
    s = roll(s, 'p1u0', [3]);
    const fail = play(s, { type: 'roll', unit: 'p0u0' }, [1, 2]);
    expect(texts(fail.ev)).toContain('탈출 실패');
    s = fail.s;
    expect(unit(s, 'p0u0').tile).toBe('t2');
    expect(unit(s, 'p0u0').jail).toBe(2);
    s = roll(s, 'p1u0', [1]);
    s = roll(s, 'p0u0', [4, 4, 3]); // 탈출 + 이동 3
    expect(unit(s, 'p0u0').jail).toBe(0);
    expect(unit(s, 'p0u0').tile).toBe('t5');
  });

  it('감옥은 탈출 못 해도 3턴이 지나면 풀린다', () => {
    let s = roll(newGame(line(['start', 'empty', 'jail', ...Array<TileKind>(30).fill('empty'), 'goal'])), 'p0u0', [2]);
    for (let i = 0; i < 3; i++) {
      s = roll(s, 'p1u0', [i === 0 ? 3 : 1]); // 감옥 칸(t2)을 피해서
      s = roll(s, 'p0u0', [1, 2]);
    }
    expect(unit(s, 'p0u0').jail).toBe(0);
    s = roll(s, 'p1u0', [1]);
    s = roll(s, 'p0u0', [2]);
    expect(unit(s, 'p0u0').tile).toBe('t4');
  });

  it('생사의 갈림길: 차이 1 → 3칸, 3 이상 → 출발점 (지나온 길로)', () => {
    const map = line(['start', 'empty', 'empty', 'empty', 'crossroads', 'empty', 'empty', 'goal']);
    const back = roll(newGame(map), 'p0u0', [4, 5, 4]);
    expect(unit(back, 'p0u0').tile).toBe('t1');
    const start = roll(newGame(map), 'p0u0', [4, 6, 1]);
    expect(unit(start, 'p0u0').tile).toBe('t0');
  });

  it('행운 칸 다음 굴림은 높은 눈만 나온다', () => {
    let s = roll(newGame(line(['start', 'luck', ...Array<TileKind>(12).fill('empty'), 'goal'])), 'p0u0', [1]);
    expect(unit(s, 'p0u0').luck).toBe('high');
    s = roll(s, 'p1u0', [2]);
    expect(() => applyAction({ ...s, rigged: [2] }, { type: 'roll', unit: 'p0u0' })).toThrow('범위 4..6');
    s = roll(s, 'p0u0', [4]);
    expect(unit(s, 'p0u0').luck).toBeNull();
  });
});

// ─── 전투 ─────────────────────────────────────────────

describe('전투', () => {
  const field = () => newGame(line(empties(12)));

  it('다른 팀 칸에 멈추면 전투 여부를 고르고, 진 쪽은 차이만큼 지나온 길로 후퇴', () => {
    const s0 = field();
    place(s0, 'p1u0', 5);
    let s = roll(s0, 'p0u0', [5]);
    expect(s.pending).toEqual({ kind: 'attack', player: 0, unit: 'p0u0', targets: [{ kind: 'unit', id: 'p1u0' }] });
    // 라겐 공격 3개 vs 벨크 방어 3개: 9 : 6, 차이 3
    const fought = play(s, { type: 'attack', target: { kind: 'unit', id: 'p1u0' } }, [3, 3, 3, 2, 2, 2]);
    // 화면이 공격받는 쪽을 알 수 있게 전투 시작 이벤트에 대상이 들어 있음
    expect(fought.ev.find((e) => e.type === 'battle-start')).toMatchObject({ unit: 'p0u0', target: { kind: 'unit', id: 'p1u0' } });
    s = fought.s;
    expect(unit(s, 'p1u0').tile).toBe('t2');
    expect(unit(s, 'p0u0').tile).toBe('t5');
    expect(s.players[0].battleWins).toBe(1);
    expect(s.pending).toEqual({ kind: 'turn', player: 1 });
  });

  it('전투하지 않기를 고를 수 있다', () => {
    const s0 = field();
    place(s0, 'p1u0', 5);
    const s = play(roll(s0, 'p0u0', [5]), { type: 'attack', target: null }).s;
    expect(unit(s, 'p1u0').tile).toBe('t5');
    expect(s.pending).toEqual({ kind: 'turn', player: 1 });
  });

  it('차이 7 이상이면 출발점으로, 공격 측이 지면 공격 측이 후퇴', () => {
    const s0 = field();
    place(s0, 'p1u0', 5);
    const s = play(roll(s0, 'p0u0', [5]), { type: 'attack', target: { kind: 'unit', id: 'p1u0' } }, [1, 1, 1, 6, 6, 6]).s;
    expect(unit(s, 'p0u0').tile).toBe('t0');
    expect(unit(s, 'p1u0').tile).toBe('t5');
    expect(s.players[1].battleWins).toBe(1);
  });

  it('결과 후 카드: 지는 쪽 먼저, 상대가 응수', () => {
    const s0 = field();
    place(s0, 'p1u0', 5);
    s0.players[0].hand = ['swap'];
    s0.players[1].hand = ['deny'];
    let s = play(roll(s0, 'p0u0', [5]), { type: 'attack', target: { kind: 'unit', id: 'p1u0' } }, [1, 1, 1, 6, 6, 6]).s;
    expect(s.pending).toEqual({ kind: 'battle-card', player: 0, side: 'attacker', phase: 'post', options: ['swap'] });
    s = play(s, { type: 'card', item: 'swap' }).s;
    expect(s.battle!.roll!.attacker.total).toBe(18);
    expect(s.pending).toEqual({ kind: 'battle-card', player: 1, side: 'defender', phase: 'post', options: ['deny'] });
    const r = play(s, { type: 'card', item: 'deny' });
    expect(texts(r.ev)).toContain('전투 무효');
    expect(unit(r.s, 'p0u0').tile).toBe('t5');
    expect(unit(r.s, 'p1u0').tile).toBe('t5');
    expect(r.s.players[0].hand).toEqual([]);
    expect(r.s.players[1].hand).toEqual([]);
  });

  it('노획한 창은 굴림 전에 쓰고, 그 전투에서는 다른 카드를 못 쓴다', () => {
    const s0 = field();
    place(s0, 'p1u0', 5);
    s0.players[0].hand = ['mirror-spear', 'swap'];
    let s = play(roll(s0, 'p0u0', [5]), { type: 'attack', target: { kind: 'unit', id: 'p1u0' } }).s;
    expect(s.pending).toMatchObject({ kind: 'battle-card', player: 0, phase: 'pre', options: ['mirror-spear'] });
    // 공격 3 + 방어 3의 절반 1 = 4개
    s = play(s, { type: 'card', item: 'mirror-spear' }, [1, 1, 1, 1, 6, 6, 6]).s;
    expect(s.players[0].hand).toEqual(['swap']);
    expect(unit(s, 'p0u0').tile).toBe('t0'); // 4 : 18로 져도 진지 교대 기회 없음
  });

  it('동점이면 다시 굴린다', () => {
    const s0 = field();
    place(s0, 'p1u0', 5);
    const r = play(roll(s0, 'p0u0', [5]), { type: 'attack', target: { kind: 'unit', id: 'p1u0' } }, [2, 2, 2, 3, 2, 1, 6, 6, 6, 1, 1, 1]);
    expect(texts(r.ev)).toContain('동점');
    expect(unit(r.s, 'p1u0').tile).toBe('t0');
  });

  it('수문장 칸은 지나가지 못하고 멈춰 무조건 전투, 이기면 수문장이 사라진다', () => {
    const map = line(empties(8), {}, [{ at: 3, keeper: 'sting-wasp' }]);
    const won = roll(newGame(map), 'p0u0', [5, 6, 6, 6, 1]);
    expect(unit(won, 'p0u0').tile).toBe('t3');
    expect(won.keepers).toEqual([]);
    const lost = roll(newGame(map), 'p0u0', [5, 1, 1, 1, 6]);
    expect(unit(lost, 'p0u0').tile).toBe('t0');
    expect(lost.keepers).toHaveLength(1);
  });

  it('정전 나팔이면 전투 없음, 결투장은 무조건 전투', () => {
    const s0 = field();
    place(s0, 'p1u0', 5);
    s0.players[1].effects.push({ type: 'truce', turns: 5, tick: 'start' });
    expect(roll(s0, 'p0u0', [5]).pending).toEqual({ kind: 'turn', player: 1 });

    const arena = newGame(line(['start', 'empty', 'arena', 'empty', 'goal']));
    place(arena, 'p1u0', 2);
    const r = play(arena, { type: 'roll', unit: 'p0u0' }, [2, 6, 6, 6, 1, 1, 1]);
    expect(texts(r.ev)).toContain('무조건 전투');
    expect(unit(r.s, 'p1u0').tile).toBe('t0');
  });

  it('문지기는 정전 나팔도 무시, 약탈자는 지나가다 처음 만난 팀에서 멈춘다', () => {
    const gk = field();
    place(gk, 'p1u0', 5);
    gk.players[1].effects.push({ type: 'truce', turns: 5, tick: 'start' });
    unit(gk, 'p1u0').effects.push({ type: 'gatekeeper', turns: 3, tick: 'start' });
    expect(texts(play(gk, { type: 'roll', unit: 'p0u0' }, [5, 6, 6, 6, 1, 1, 1]).ev)).toContain('무조건 전투');

    const raid = field();
    place(raid, 'p1u0', 2);
    unit(raid, 'p0u0').effects.push({ type: 'raider', turns: 3, tick: 'end' });
    const r = play(raid, { type: 'roll', unit: 'p0u0' }, [6, 6, 6, 6, 1, 1, 1]);
    expect(texts(r.ev)).toContain('2칸 이동');
    expect(texts(r.ev)).toContain('무조건 전투');
  });
});

// ─── 어빌리티 ─────────────────────────────────────────

describe('어빌리티', () => {
  it('게이지가 차지 않으면 못 쓰고, 한 턴에 한 번만', () => {
    const s = newGame(line(empties(12)), [[solo('ragen')], [solo('belk')]]);
    expect(() => applyAction(s, { type: 'ability', unit: 'p0u0', chessman: 'ragen' })).toThrow('게이지');
    unit(s, 'p0u0').members[0].gauge = 100;
    const after = play(s, { type: 'ability', unit: 'p0u0', chessman: 'ragen' }).s;
    expect(unit(after, 'p0u0').members[0].gauge).toBe(0);
    unit(after, 'p0u0').members[0].gauge = 100;
    expect(() => applyAction(after, { type: 'ability', unit: 'p0u0', chessman: 'ragen' })).toThrow('한 번');
  });

  it('공격 계열은 내 턴 끝에, 방어 계열은 다음 내 턴 시작에 줄어든다', () => {
    let s = newGame(line(empties(30)), [[solo('ragen')], [solo('belk')]]);
    unit(s, 'p0u0').members[0].gauge = 100;
    s = play(s, { type: 'ability', unit: 'p0u0', chessman: 'ragen' }).s; // 공격 B: 주사위 +1, 2턴
    expect(combatantForUnit(s, unit(s, 'p0u0'), 'attacker', false, '').extraDice).toBe(1);
    s = roll(s, 'p0u0', [1]);
    expect(unit(s, 'p0u0').effects[0].turns).toBe(1);

    unit(s, 'p1u0').members[0].gauge = 100;
    s = play(s, { type: 'ability', unit: 'p1u0', chessman: 'belk' }).s; // 방어 B: 주사위 +1, 2턴
    s = roll(s, 'p1u0', [2]);
    expect(unit(s, 'p1u0').effects[0].turns).toBe(2); // 내 턴이 끝나도 그대로
    expect(combatantForUnit(s, unit(s, 'p1u0'), 'defender', false, '').extraDice).toBe(1);

    s = roll(s, 'p0u0', [2]);
    expect(unit(s, 'p0u0').effects).toEqual([]); // 공격 B 2턴 끝
    expect(unit(s, 'p1u0').effects[0].turns).toBe(1); // 다음 내 턴 시작에 1 감소
    s = roll(s, 'p1u0', [2]);
    s = roll(s, 'p0u0', [2]);
    expect(unit(s, 'p1u0').effects).toEqual([]);
  });

  it('불괴의 성벽은 방어할 때 24 고정, 섬광 도약은 이동하고 공·방 주사위 −1', () => {
    let s = newGame(line(empties(30)), [[solo('astel')], [solo('graum')]]);
    unit(s, 'p0u0').members[0].gauge = 100;
    s = play(s, { type: 'ability', unit: 'p0u0', chessman: 'astel' }, [7]).s;
    expect(unit(s, 'p0u0').tile).toBe('t7');
    expect(effectiveChessman(s, unit(s, 'p0u0'), unit(s, 'p0u0').members[0]).attack).toBe(3);
    s = roll(s, 'p0u0', [1]);
    unit(s, 'p1u0').members[0].gauge = 100;
    s = play(s, { type: 'ability', unit: 'p1u0', chessman: 'graum' }).s;
    expect(combatantForUnit(s, unit(s, 'p1u0'), 'defender', false, '').fixedTotal).toBe(24);
    expect(combatantForUnit(s, unit(s, 'p1u0'), 'attacker', false, '').fixedTotal).toBeNull();
  });

  it('고정값끼리 같으면(24 : 24) 멈추지 않고 고정 없이 주사위로 다시 굴림', () => {
    const s0 = newGame(line(empties(30)), [[solo('rokan')], [solo('graum')]]);
    place(s0, 'p1u0', 5);
    unit(s0, 'p0u0').effects.push({ type: 'fixed', chessman: 'rokan', role: 'attack', value: 24, turns: 2, tick: 'end' });
    unit(s0, 'p1u0').effects.push({ type: 'fixed', chessman: 'graum', role: 'defense', value: 24, turns: 2, tick: 'start' });
    // 공격 4개·방어 4개를 두 번: 첫 굴림은 24 : 24, 둘째 굴림은 주사위 합
    const r = play(roll(s0, 'p0u0', [5]), { type: 'attack', target: { kind: 'unit', id: 'p1u0' } }, [1, 1, 1, 1, 1, 1, 1, 1, 6, 6, 6, 5, 1, 1, 1, 1]);
    const rolls = r.ev.filter((e) => e.type === 'battle-roll' && e.roll).map((e) => e.roll!);
    expect(rolls).toHaveLength(2);
    expect([rolls[0].attacker.fixed, rolls[0].defender.fixed]).toEqual([24, 24]);
    expect([rolls[1].attacker.fixed, rolls[1].defender.fixed]).toEqual([null, null]);
    expect(rolls[1].attacker.dice).toEqual([6, 6, 6, 5]);
    expect(texts(r.ev)).toContain('고정값 없이 주사위로');
    expect(r.ev.some((e) => e.type === 'battle-result' && e.unit === 'p0u0')).toBe(true);
  });

  it('차원 보행은 칸 수를 골라야 한다', () => {
    const s = newGame(line(empties(12)), [[solo('nia')], [solo('belk')]]);
    unit(s, 'p0u0').members[0].gauge = 100;
    expect(() => applyAction(s, { type: 'ability', unit: 'p0u0', chessman: 'nia' })).toThrow('1~6');
    expect(unit(play(s, { type: 'ability', unit: 'p0u0', chessman: 'nia', steps: 6 }).s, 'p0u0').tile).toBe('t6');
  });
});

// ─── 아이템 ───────────────────────────────────────────

describe('아이템 (자기 턴)', () => {
  const g = () => newGame(line(['start', 'empty', 'empty', 'luck', ...Array<TileKind>(20).fill('empty'), 'goal']));

  it('강행군은 고른 만큼 전진, 아이템은 한 턴에 한 장', () => {
    const s0 = g();
    s0.players[0].hand = ['feather-leap', 'gale-boots'];
    const s = play(s0, { type: 'item', item: 'feather-leap', unit: 'p0u0', steps: 9 }).s;
    expect(unit(s, 'p0u0').tile).toBe('t9');
    expect(unit(s, 'p0u0').members[0].gauge).toBe(0); // 아이템 이동은 게이지 없음
    expect(s.pending).toEqual({ kind: 'turn', player: 0 }); // 아직 굴리지 않음
    expect(() => applyAction(s, { type: 'item', item: 'gale-boots' })).toThrow('한 장');
  });

  it('진형 정비로 뒤로 가면 그 칸 효과가 발동한다', () => {
    const s0 = g();
    place(s0, 'p0u0', 5);
    s0.players[0].hand = ['step-tune'];
    const s = play(s0, { type: 'item', item: 'step-tune', unit: 'p0u0', steps: -2 }).s;
    expect(unit(s, 'p0u0').tile).toBe('t3');
    expect(unit(s, 'p0u0').luck).toBe('high');
  });

  it('전령의 군화는 이동 주사위 +1, 참모의 지휘봉은 솔로 공격 +1', () => {
    const s0 = g();
    s0.players[0].hand = ['gale-boots'];
    let s = play(s0, { type: 'item', item: 'gale-boots' }).s;
    expect(moveDiceFor(effectiveTeam(s, unit(s, 'p0u0')), moveOptionsForUnit(s, unit(s, 'p0u0')).extraDice)).toEqual({ count: 2, sides: 6 });
    s = roll(s, 'p0u0', [1, 2]);
    expect(unit(s, 'p0u0').tile).toBe('t3');

    s.players[1].hand = ['sage-ring'];
    s = play(s, { type: 'item', item: 'sage-ring' }).s;
    expect(combatantForUnit(s, unit(s, 'p1u0'), 'attacker', false, '').extraDice).toBe(1);
  });

  it('등불 기름은 아군, 연막은 나를 뺀 모두', () => {
    const s0 = g();
    unit(s0, 'p1u0').members[0].gauge = 10;
    s0.players[0].hand = ['charge-50', 'disrupt-25'];
    let s = play(s0, { type: 'item', item: 'charge-50' }).s;
    expect(unit(s, 'p0u0').members[0].gauge).toBe(50);
    s = roll(s, 'p0u0', [1]);
    s = roll(s, 'p1u0', [2]);
    s = play(s, { type: 'item', item: 'disrupt-25' }).s;
    expect(unit(s, 'p1u0').members[0].gauge).toBe(0);
    expect(unit(s, 'p0u0').members[0].gauge).toBe(57);
  });

  it('보급로 차단은 지력 외 스탯 반감, 사용자 3턴·다른 사람 2턴', () => {
    const s0 = g();
    s0.players[0].hand = ['collapse'];
    const s = play(s0, { type: 'item', item: 'collapse' }).s;
    const ragen = effectiveChessman(s, unit(s, 'p0u0'), unit(s, 'p0u0').members[0]);
    expect([ragen.move, ragen.attack, ragen.defense, ragen.intellect]).toEqual([1, 1, 1, 1]);
    expect(s.players[0].effects).toEqual([{ type: 'collapse', turns: 3, tick: 'end' }]);
    expect(s.players[1].effects).toEqual([{ type: 'collapse', turns: 2, tick: 'end' }]);
  });

  it('그림자 표식을 감옥에서 쓰면 칸이 저주의 칸이 되고 감옥에서 풀린다', () => {
    let s = newGame(line(['start', 'jail', ...Array<TileKind>(10).fill('empty'), 'goal']));
    s = roll(s, 'p0u0', [1]);
    s = roll(s, 'p1u0', [3]);
    s.players[0].hand = ['curse-seal'];
    s = play(s, { type: 'item', item: 'curse-seal', unit: 'p0u0' }).s;
    expect(s.overrides.t1).toBe('curse');
    expect(unit(s, 'p0u0').jail).toBe(0);
  });

  it('매설 화약은 멈춘 팀을 출발점으로, 소집령은 앞 빈 칸에 수문장', () => {
    let s = g();
    s.players[0].hand = ['trap-bomb', 'summon-c'];
    expect(placementTiles(s, unit(s, 'p0u0'))).toEqual(['t1', 't2', 't3', 't4', 't5', 't6']);
    expect(() => applyAction(s, { type: 'item', item: 'trap-bomb', unit: 'p0u0', tile: 't7' })).toThrow('빈 칸');
    s = play(s, { type: 'item', item: 'trap-bomb', unit: 'p0u0', tile: 't2' }).s;
    s = roll(s, 'p0u0', [3]); // 지나가면 안 터짐
    expect(s.bombs).toEqual(['t2']);
    s = roll(s, 'p1u0', [2]);
    expect(unit(s, 'p1u0').tile).toBe('t0');
    expect(s.bombs).toEqual([]);

    s = play(s, { type: 'item', item: 'summon-c', unit: 'p0u0', tile: 't5' }, [0]).s;
    expect(s.keepers).toEqual([{ id: 'k0', keeper: 'armor-bug', tile: 't5' }]);
  });
});

describe('합류', () => {
  it('같은 칸의 내 유닛끼리 자리를 정해 합류, 잘못된 자리는 거부', () => {
    const s = newGame(line(empties(8)), [[solo('ragen'), solo('belk')], [solo('toan')]]);
    expect(() => applyAction(s, { type: 'merge', unit: 'p0u1', into: 'p0u0', slots: { ragen: 'attack', belk: 'attack' } })).toThrow();
    const r = play(s, { type: 'merge', unit: 'p0u1', into: 'p0u0', slots: { ragen: 'attack', belk: 'defense' } }).s;
    expect(r.units.filter((u) => u.owner === 0)).toHaveLength(1);
    expect(unit(r, 'p0u0').members.map((m) => m.slot)).toEqual(['attack', 'defense']);
    expect(r.pending).toEqual({ kind: 'turn', player: 0 });
  });
});

// ─── 전체 판 ───────────────────────────────────────────

function checkInvariants(s: GameState): void {
  for (const p of s.players) expect(p.hand.length).toBeLessThanOrEqual(5);
  for (const u of s.units) {
    expect(s.map.tiles.some((t) => t.id === u.tile)).toBe(true);
    expect(u.trail[u.trail.length - 1]).toBe(u.tile);
    expect(u.trail[0]).toBe(s.map.start);
    for (const m of u.members) {
      expect(m.gauge).toBeGreaterThanOrEqual(0);
      expect(m.gauge).toBeLessThanOrEqual(100);
    }
  }
}

describe('한 판 전체', () => {
  it('applyAction은 원래 상태를 바꾸지 않는다', () => {
    const { state } = createGame(sampleConfig(5));
    const before = JSON.stringify(state);
    applyAction(state, botAction(state));
    expect(JSON.stringify(state)).toBe(before);
  });

  it('아무 규칙상 가능한 행동을 무작위로 골라도 오류 없이 끝까지 간다 (60판)', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const pick = new Rng(seed * 31);
      const config = { ...sampleConfig(seed, 2 + (seed % 3)), startHand: 5 };
      let s = createGame(config).state;
      let steps = 0;
      while (s.pending.kind !== 'over' && s.turn.number <= 500) {
        s = applyAction(s, pick.pick(legalActions(s))).state;
        if (++steps % 25 === 0) checkInvariants(s);
      }
      checkInvariants(s);
      expect(s.pending.kind, `seed ${seed}`).toBe('over');
    }
  });

  it('봇끼리 한 판을 끝내고 사람이 읽는 기록을 낸다 (30판)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = simulate(sampleConfig(seed, 2 + (seed % 3)));
      expect(r.finished, `seed ${seed}`).toBe(true);
      expect(r.state.ranking).toHaveLength(r.state.players.length);
      expect(formatGame(r)).toContain('승리');
    }
  });

  it('같은 시드는 같은 판을 만든다 (리플레이)', () => {
    const a = simulate(sampleConfig(9));
    const b = simulate(sampleConfig(9));
    expect(a.events.map((e) => e.text)).toEqual(b.events.map((e) => e.text));
  });
});
