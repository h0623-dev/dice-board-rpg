import { describe, expect, it } from 'vitest';
import { ITEM_IDS, Rng, applyAction, autoFormation, botAction, createGame, habitBotAction, type Action, type GameState } from '../src/rules';
import { LobbyCore } from '../src/net/lobby-core';
import { BOT_DELAY, DROP_GRACE, EMPTY_GRACE, RoomCore, SYNC_WAIT } from '../src/net/room-core';
import { cleanText, parseMessage, type LobbyOut, type RoomOut } from '../src/net/protocol';

/** 가짜 시계·타이머로 방 하나를 돌림 */
function harness(password = '') {
  let now = 1_000;
  let timer: number | null = null;
  const inbox = new Map<string, RoomOut[]>();
  const reports: unknown[] = [];
  const rng = new Rng(11);
  const room = new RoomCore('r1', 7, '시험 방', password, {
    send: (c, m) => (inbox.get(c) ?? inbox.set(c, []).get(c)!).push(structuredClone(m)),
    report: (s) => reports.push(s),
    now: () => now,
    setTimer: (ms) => (timer = ms === null ? null : now + ms),
    random: () => rng.next(),
  });
  const advance = (ms: number) => {
    const end = now + ms;
    while (timer !== null && timer <= end) {
      now = timer;
      timer = null;
      room.tick();
    }
    now = end;
  };
  const last = <T extends RoomOut['t']>(c: string, t: T) => [...(inbox.get(c) ?? [])].reverse().find((m) => m.t === t) as Extract<RoomOut, { t: T }> | undefined;
  const all = <T extends RoomOut['t']>(c: string, t: T) => (inbox.get(c) ?? []).filter((m) => m.t === t) as Extract<RoomOut, { t: T }>[];
  return { room, inbox, reports, advance, last, all, get now() { return now; } };
}

/** 받은 행동으로 클라이언트 쪽 상태를 다시 만듦 */
function clientState(h: ReturnType<typeof harness>, c: string): { state: GameState; actions: Action[] } {
  const g = h.last(c, 'game')!.game;
  let state = createGame(g.config).state;
  const actions = [...g.actions];
  for (const a of h.all(c, 'action')) if (a.at === actions.length) actions.push(a.action);
  for (const a of actions) state = applyAction(state, a).state;
  return { state, actions };
}

describe('온라인 대기방', () => {
  it('들어오면 자리에 앉고, 첫 사람이 방장', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    const view = h.last('b', 'room')!.room;
    expect(view.seats.filter((s) => s.kind === 'human').map((s) => s.name)).toEqual(['아린', '보람']);
    expect(view.seats.find((s) => s.you)!.name).toBe('보람');
    expect(view.seats.find((s) => s.host)!.name).toBe('아린');
    expect(h.last('a', 'chat')!.line.text).toContain('보람');
  });

  it('방장이 내 맵을 고르면 모두에게 같은 맵이 가고, 이름의 욕설은 가림. 틀린 번호는 거절', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    const settings = h.last('a', 'room')!.room.settings;
    const pick = (mapId: string) => h.room.message('a', { t: 'settings', settings: { ...settings, mapId } });
    pick('my.ring-woods.03p.감옥 숲');
    expect(h.last('b', 'room')!.room.settings.mapId).toBe('my.ring-woods.03p.감옥 숲');
    expect(h.room.summary().mapName).toBe('감옥 숲');
    pick('my.ring-woods.zzz.엉뚱');
    expect(h.last('a', 'error')).toBeTruthy();
    expect(h.last('b', 'room')!.room.settings.mapId).toBe('my.ring-woods.03p.감옥 숲');
    pick('my.ring-woods.03p.시발 숲');
    expect(h.room.summary().mapName).not.toContain('시발');
    for (const c of ['a', 'b']) h.room.message(c, { t: 'formation', units: autoFormation(new Rng(3), null) });
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    const map = clientState(h, 'b').state.map;
    expect(map.tiles.find((t) => t.id === 'c03')!.kind).toBe('jail');
    expect(map.id).toBe(h.last('b', 'room')!.room.settings.mapId);
  });

  it('방장만 내보낼 수 있고, 내보낸 사람은 다시 못 들어옴', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    h.room.message('b', { t: 'kick', seat: 0 });
    expect(h.last('b', 'error')!.text).toContain('방장');
    h.room.message('a', { t: 'kick', seat: 1 });
    expect(h.last('b', 'denied')!.text).toContain('내보냈');
    expect(h.room.members.has('b')).toBe(false);
    expect(h.last('a', 'room')!.room.seats[1].kind).toBe('empty');
    h.room.join('b', '보람', '');
    expect(h.all('b', 'denied').length).toBe(2);
    expect(h.room.members.has('b')).toBe(false);
    // 방장 자신은 못 내보냄
    h.room.message('a', { t: 'kick', seat: 0 });
    expect(h.room.members.has('a')).toBe(true);
  });

  it('방을 열어 둔 채 봇과 두는 중이면 자리에 보이고, 들어온 사람에게 알려 줌', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.message('a', { t: 'busy', what: 'game' });
    h.room.join('b', '보람', '');
    expect(h.last('b', 'room')!.room.seats[0].busy).toBe('game');
    expect(h.last('b', 'chat')!.line.text).toContain('봇과 두며 기다리는 중');
    // 이상한 값은 없는 것으로, 돌아오면 지워짐
    h.room.message('b', { t: 'busy', what: '아무거나' as never });
    expect(h.last('a', 'room')!.room.seats[1].busy).toBeUndefined();
    h.room.message('a', { t: 'busy', what: null });
    expect(h.last('b', 'room')!.room.seats[0].busy).toBeUndefined();
    // 끊겼다 돌아와도 그대로, 판이 시작되면 모두 지움
    h.room.message('b', { t: 'busy', what: 'replay' });
    h.room.message('b', { t: 'ready', ready: true });
    for (const c of ['a', 'b']) h.room.message(c, { t: 'formation', units: autoFormation(new Rng(3), h.room.settings.summonCap) });
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    expect(h.room.game).not.toBeNull();
    expect(h.last('a', 'room')!.room.seats.some((x) => x.busy)).toBe(false);
  });

  it('방장 넘기기, 구경꾼 목록', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    h.room.message('b', { t: 'host', seat: 0 });
    expect(h.last('b', 'error')!.text).toContain('방장');
    h.room.message('a', { t: 'host', seat: 1 });
    expect(h.room.host).toBe('b');
    expect(h.last('a', 'room')!.room.seats[1].host).toBe(true);
    expect(h.last('a', 'chat')!.line.text).toContain('보람 님이 방장');
    // 판 중에 들어온 사람은 구경꾼으로 보임
    h.room.message('b', { t: 'seat-kind', seat: 2, kind: 'bot' });
    for (const c of ['a', 'b']) h.room.message(c, { t: 'formation', units: h.last('b', 'room')!.room.seats[2].units });
    h.room.message('a', { t: 'ready', ready: true });
    h.room.message('b', { t: 'start' });
    expect(h.room.phase).toBe('playing');
    h.room.join('c', '채원', '');
    expect(h.last('c', 'room')!.room.spectators).toEqual(['채원']);
  });

  it('사용자 지정 룰: 방장이 고른 카드와 손패가 판 설정으로 감', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    const base = h.last('a', 'room')!.room.settings;
    h.room.message('a', { t: 'settings', settings: { ...base, rule: 'custom', customItems: [] } });
    h.room.message('a', { t: 'seat-kind', seat: 2, kind: 'bot' });
    for (const c of ['a', 'b']) h.room.message(c, { t: 'formation', units: h.last('b', 'room')!.room.seats[2].units });
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    expect(h.room.phase).toBe('waiting');
    expect(h.last('a', 'error')!.text).toContain('1종 이상');
    const two = ITEM_IDS.slice(0, 2);
    h.room.message('a', { t: 'settings', settings: { ...base, rule: 'custom', customItems: [...two, 'nope' as never], customHand: 5 } });
    expect(h.last('b', 'room')!.room.settings.customItems).toEqual(two);
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    expect(h.room.phase).toBe('playing');
    const g = h.last('b', 'game')!.game;
    expect(g.config.itemPool).toEqual(two);
    expect(g.config.startHand).toBe(5);
  });

  it('방 요약에 접속한 사람 이름 (대기실 친구 찾기) [제안]', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    expect(h.room.summary().names).toEqual(['아린', '보람']);
    h.room.leave('b');
    expect(h.room.summary().names).toEqual(['아린']);
    expect((h.reports.at(-1) as { names: string[] }).names).toEqual(['아린']);
  });

  it('관전 막기: 판 중에는 새 사람이 못 들어오고, 끊긴 자리 주인은 돌아옴', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    h.room.message('b', { t: 'settings', settings: { ...h.last('a', 'room')!.room.settings, noWatch: true } });
    expect(h.last('a', 'room')!.room.settings.noWatch).toBeUndefined();
    h.room.message('a', { t: 'settings', settings: { ...h.last('a', 'room')!.room.settings, noWatch: true } });
    expect(h.last('b', 'room')!.room.settings.noWatch).toBe(true);
    expect(h.room.summary().noWatch).toBe(true);
    h.room.message('a', { t: 'seat-kind', seat: 2, kind: 'bot' });
    for (const c of ['a', 'b']) h.room.message(c, { t: 'formation', units: h.last('b', 'room')!.room.seats[2].units });
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    expect(h.room.phase).toBe('playing');
    h.room.join('c', '채원', '');
    expect(h.last('c', 'denied')!.text).toContain('관전');
    h.room.leave('b');
    h.room.join('b', '보람', '');
    expect(h.last('b', 'game')).toBeDefined();
    expect(h.all('b', 'denied').length).toBe(0);
  });

  it('비밀번호가 틀리면 못 들어옴, 같은 이름은 번호를 붙임', () => {
    const h = harness('1234');
    h.room.join('a', '아린', '1234');
    h.room.join('x', '침입', '0000');
    expect(h.last('x', 'denied')!.text).toContain('비밀번호');
    h.room.join('b', '아린', '1234');
    expect(h.last('b', 'room')!.room.seats.find((s) => s.you)!.name).toBe('아린2');
  });

  it('방장만 설정·시작, 준비 안 된 사람이 있으면 시작 못 함', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    h.room.message('b', { t: 'start' });
    expect(h.last('b', 'error')!.text).toContain('방장');
    h.room.message('a', { t: 'seat-kind', seat: 2, kind: 'bot' });
    for (const c of ['a', 'b']) h.room.message(c, { t: 'formation', units: h.last('a', 'room')!.room.seats[2].units });
    h.room.message('a', { t: 'start' });
    expect(h.last('a', 'error')!.text).toContain('준비');
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    expect(h.room.phase).toBe('playing');
    expect(h.last('a', 'game')!.game.you).toBe(0);
    expect(h.last('b', 'game')!.game.you).toBe(1);
  });

  it('한 판을 끝까지: 사람 둘 + 봇 둘, 모두 같은 행동을 받고 상태가 같음', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    h.room.message('a', { t: 'settings', settings: { ...h.room.settings, turnTime: 10 } });
    h.room.message('a', { t: 'seat-kind', seat: 2, kind: 'bot' });
    h.room.message('a', { t: 'seat-kind', seat: 3, kind: 'bot' });
    const units = h.last('a', 'room')!.room.seats[2].units;
    const other = h.last('a', 'room')!.room.seats[3].units;
    h.room.message('a', { t: 'formation', units });
    h.room.message('b', { t: 'formation', units: other });
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    let guard = 0;
    while (h.room.phase === 'playing' && guard++ < 5000) {
      for (const c of ['a', 'b']) {
        const { state, actions } = clientState(h, c);
        h.room.message(c, { t: 'synced', at: actions.length });
        const g = h.last(c, 'game')!.game;
        if (state.pending.kind !== 'over' && state.pending.player === g.you) h.room.message(c, { t: 'act', at: actions.length, action: botAction(state) });
      }
      h.advance(BOT_DELAY);
    }
    expect(h.room.phase).toBe('waiting');
    expect(h.last('a', 'ended')).toBeTruthy();
    const A = clientState(h, 'a');
    const B = clientState(h, 'b');
    expect(A.state.pending.kind).toBe('over');
    expect(A.state).toEqual(B.state);
    // 판이 끝나면 준비가 풀림
    expect(h.last('b', 'room')!.room.seats.every((s) => !s.ready)).toBe(true);
  });

  it('봇 실력 「저마다 다르게」: 서버의 봇이 버릇대로 두고, 화면에도 같은 실력으로 알림', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.message('a', { t: 'settings', settings: { ...h.room.settings, turnTime: 10, botLevel: 'habit' } });
    for (const seat of [1, 2, 3]) h.room.message('a', { t: 'seat-kind', seat, kind: 'bot' });
    h.room.message('a', { t: 'formation', units: h.last('a', 'room')!.room.seats[1].units });
    h.room.message('a', { t: 'start' });
    const start = h.last('a', 'game')!.game;
    expect(start.botLevel).toBe('habit');
    let guard = 0;
    while (h.room.phase === 'playing' && guard++ < 5000) {
      const { state, actions } = clientState(h, 'a');
      h.room.message('a', { t: 'synced', at: actions.length });
      if (state.pending.kind !== 'over' && state.pending.player === start.you) h.room.message('a', { t: 'act', at: actions.length, action: botAction(state) });
      h.advance(BOT_DELAY);
    }
    let s = createGame(start.config).state;
    const { actions } = clientState(h, 'a');
    for (const a of actions) {
      if (s.pending.kind !== 'over' && s.pending.player !== start.you) expect(a).toEqual(habitBotAction(s));
      s = applyAction(s, a).state;
    }
    expect(s.pending.kind).toBe('over');
  });

  it('연전: 같은 자리로 이어 하면 판마다 순위 점수를 더하고, 설정을 바꾸면 처음부터', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.message('a', { t: 'settings', settings: { ...h.room.settings, turnTime: 10, series: 3 } });
    h.room.message('a', { t: 'seat-kind', seat: 1, kind: 'bot' });
    h.room.message('a', { t: 'formation', units: h.last('a', 'room')!.room.seats[1].units });
    const play = () => {
      h.inbox.clear();
      h.room.message('a', { t: 'start' });
      expect(h.room.phase).toBe('playing');
      const start = h.last('a', 'game')!.game;
      let guard = 0;
      while (h.room.phase === 'playing' && guard++ < 5000) {
        const { state, actions } = clientState(h, 'a');
        h.room.message('a', { t: 'synced', at: actions.length });
        if (state.pending.kind !== 'over' && state.pending.player === start.you) h.room.message('a', { t: 'act', at: actions.length, action: botAction(state) });
        h.advance(BOT_DELAY);
      }
      expect(h.room.phase).toBe('waiting');
      return start;
    };
    expect(play().series).toEqual({ total: 3, ranks: [] });
    let sr = h.last('a', 'room')!.room.series!;
    expect(sr.played).toBe(1);
    expect(sr.table.map((x) => x.points).sort()).toEqual([0, 1]);
    expect(play().series!.ranks.length).toBe(1);
    expect(play().series!.ranks.length).toBe(2);
    sr = h.last('a', 'room')!.room.series!;
    expect(sr.played).toBe(3);
    expect(sr.table.reduce((t, x) => t + x.points, 0)).toBe(3);
    // 다 끝난 연전 뒤에 시작하면 새 연전
    expect(play().series!.ranks.length).toBe(0);
    // 설정을 바꾸면 연전 기록이 사라짐
    h.room.message('a', { t: 'settings', settings: { ...h.room.settings, turnTime: 20 } });
    expect(h.last('a', 'room')!.room.series).toBeUndefined();
  });

  it('남의 차례·이상한 행동은 받지 않음, 시간이 다 되면 자동 진행', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    h.room.message('a', { t: 'settings', settings: { ...h.room.settings, turnTime: 10 } });
    h.room.message('a', { t: 'seat-kind', seat: 2, kind: 'bot' });
    const units = h.last('a', 'room')!.room.seats[2].units;
    h.room.message('a', { t: 'formation', units });
    h.room.message('b', { t: 'formation', units });
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    const first = clientState(h, 'a').state;
    const p = first.pending.kind === 'over' ? -1 : first.pending.player;
    const mover = p === 0 ? 'a' : p === 1 ? 'b' : null;
    if (mover) {
      const notMover = mover === 'a' ? 'b' : 'a';
      h.room.message(notMover, { t: 'act', at: 0, action: botAction(first) });
      expect(h.last(notMover, 'error')!.text).toContain('차례');
      h.room.message(mover, { t: 'act', at: 0, action: { type: 'branch', tile: 'nowhere' } });
      expect(h.last(mover, 'error')!.text).toContain('할 수 없는');
      // 아무도 안 따라와도 기다리다 시계를 걸고, 시간이 다 되면 자동
      h.advance(SYNC_WAIT + 10_000 + 3_000);
      expect(h.all('a', 'action').some((a) => a.at === 0 && a.auto)).toBe(true);
    }
  });

  it('판 도중 끊긴 사람은 잠시 기다렸다 자동 진행, 다시 들어오면 판을 이어 받음', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    h.room.message('a', { t: 'seat-kind', seat: 2, kind: 'bot' });
    const bot = h.last('a', 'room')!.room.seats[2].units;
    h.room.message('a', { t: 'formation', units: bot });
    h.room.message('b', { t: 'formation', units: bot });
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    h.room.leave('b');
    expect(h.room.phase).toBe('playing');
    h.advance(DROP_GRACE + SYNC_WAIT * 4);
    const before = h.all('a', 'action').length;
    expect(before).toBeGreaterThan(0);
    h.room.join('b', '보람', '');
    const g = h.last('b', 'game')!.game;
    expect(g.you).toBe(1);
    expect(g.actions.length).toBe(h.all('a', 'action').length);
  });

  const soloGame = (turnTime: number | null = null) => {
    const h = harness();
    h.room.join('a', '아린', '');
    if (turnTime) h.room.message('a', { t: 'settings', settings: { ...h.room.settings, turnTime: turnTime as never } });
    h.room.message('a', { t: 'seat-kind', seat: 1, kind: 'bot' });
    h.room.message('a', { t: 'formation', units: h.last('a', 'room')!.room.seats[1].units });
    h.room.message('a', { t: 'start' });
    return h;
  };

  it('사람이 모두 나간 판은 1분 멈춰 두고, 돌아오지 않으면 그만두고 방을 닫음', () => {
    const h = soloGame();
    h.room.leave('a');
    expect(h.room.phase).toBe('playing');
    const n = h.room.game!.actions.length;
    h.advance(EMPTY_GRACE - 1000);
    expect(h.room.game!.actions.length).toBe(n); // 보는 사람이 없는 동안 봇도 두지 않음
    expect(h.reports.at(-1)).not.toBeNull();
    h.advance(2000);
    expect(h.room.phase).toBe('waiting');
    expect(h.reports.at(-1)).toBeNull();
  });

  it('1분 안에 돌아오면 방장인 채로 그 판을 이어 가고, 차례 시계는 처음부터', () => {
    const h = soloGame(30);
    // 내 차례가 올 때까지
    for (let i = 0; i < 400 && (h.room.game!.state.pending as { player?: number }).player !== 0; i++) {
      h.room.message('a', { t: 'synced', at: h.room.game!.actions.length });
      h.advance(BOT_DELAY);
    }
    h.room.message('a', { t: 'synced', at: h.room.game!.actions.length });
    const at = h.room.game!.actions.length;
    h.advance(20_000);
    h.room.leave('a', false);
    h.advance(50_000);
    h.room.join('a', '아린', '');
    expect(h.last('a', 'game')!.game.actions.length).toBe(at);
    expect(h.last('a', 'room')!.room.seats.find((s) => s.you)!.host).toBe(true);
    h.room.message('a', { t: 'synced', at });
    h.advance(25_000);
    expect(h.room.game!.actions.length).toBe(at); // 끊기기 전에 쓴 20초는 넣지 않음
    h.advance(10_000);
    expect(h.room.game!.actions.length).toBeGreaterThan(at);
    expect(h.reports.at(-1)).not.toBeNull();
  });

  it('둘 다 끊겼다가 한 사람만 돌아오면 그 사람이 방장이고, 다른 사람 차례는 기다린 뒤 자동 진행', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.join('b', '보람', '');
    h.room.message('a', { t: 'seat-kind', seat: 2, kind: 'bot' });
    const units = h.last('a', 'room')!.room.seats[2].units;
    h.room.message('a', { t: 'formation', units });
    h.room.message('b', { t: 'formation', units });
    h.room.message('b', { t: 'ready', ready: true });
    h.room.message('a', { t: 'start' });
    h.room.leave('a', false);
    h.room.leave('b', false);
    h.advance(30_000);
    const n = h.room.game!.actions.length;
    h.room.join('b', '보람', '');
    expect(h.last('b', 'room')!.room.seats.find((s) => s.you)!.host).toBe(true);
    let most = n;
    for (let i = 0; i < 40 && h.room.game; i++) {
      const g = h.room.game;
      const p = g.state.pending;
      most = g.actions.length;
      h.room.message('b', { t: 'synced', at: g.actions.length });
      if (p.kind !== 'over' && p.player === g.seatOfPlayer.indexOf(1)) h.room.message('b', { t: 'act', at: g.actions.length, action: botAction(g.state) });
      h.advance(DROP_GRACE);
    }
    expect(most).toBeGreaterThan(n + 5);
  });

  it('대기 중에 혼자 끊기면 방과 자리를 1분 지킴. 스스로 나가면 바로 닫음', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.message('a', { t: 'seat-kind', seat: 1, kind: 'bot' });
    h.room.message('a', { t: 'formation', units: h.last('a', 'room')!.room.seats[1].units });
    h.room.leave('a', false);
    expect(h.reports.at(-1)).not.toBeNull();
    // 그 사이 초대받은 친구가 들어옴: 방장은 아직 아린
    h.advance(30_000);
    h.room.join('b', '보람', '');
    expect(h.last('b', 'room')!.room.seats.find((s) => s.host)!.name).toBe('아린');
    h.advance(20_000);
    h.room.join('a', '아린', '');
    const seats = h.last('a', 'room')!.room.seats;
    expect(seats.find((s) => s.you)).toMatchObject({ name: '아린', host: true });
    expect(seats.find((s) => s.you)!.units.length).toBeGreaterThan(0);
    h.advance(EMPTY_GRACE * 2);
    expect(h.room.members.size).toBe(2);
    h.room.leave('b');
    h.room.leave('a');
    expect(h.reports.at(-1)).toBeNull();
  });

  it('대기 중 끊긴 방장이 안 돌아오면 자리를 비우고 남은 사람이 방장, 아무도 없으면 닫음', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.leave('a', false);
    h.advance(10_000);
    h.room.join('b', '보람', '');
    h.advance(EMPTY_GRACE);
    const seats = h.last('b', 'room')!.room.seats;
    expect(seats.filter((s) => s.kind === 'human').map((s) => [s.name, s.host])).toEqual([['보람', true]]);
    h.room.leave('b', false);
    expect(h.reports.at(-1)).not.toBeNull();
    h.advance(EMPTY_GRACE + 1);
    expect(h.reports.at(-1)).toBeNull();
  });

  it('팀전으로 바꾸면 앞자리를 봇으로 채우고, 뒷자리 사람이 있으면 거절', () => {
    const h = harness();
    h.room.join('a', '아린', '');
    h.room.message('a', { t: 'settings', settings: { ...h.room.settings, mode: '2v2' } });
    const seats = h.last('a', 'room')!.room.seats;
    expect(seats.slice(0, 4).map((s) => s.kind)).toEqual(['human', 'bot', 'bot', 'bot']);
    expect(seats.slice(4).every((s) => s.kind === 'empty')).toBe(true);
    // 다시 개인전 → 6자리, 다섯째에 사람이 앉은 뒤 팀전 2:2는 거절
    h.room.message('a', { t: 'settings', settings: { ...h.room.settings, mode: 'solo' } });
    for (const c of ['b', 'c', 'd', 'e']) h.room.join(c, c, '');
    expect(h.last('b', 'room')!.room.seats.findIndex((s) => s.you)).toBeGreaterThanOrEqual(4);
    // 빈자리가 없으면 봇 자리를 내줌
    expect(h.last('e', 'room')!.room.seats.filter((s) => s.kind === 'human')).toHaveLength(5);
    h.room.message('a', { t: 'settings', settings: { ...h.room.settings, mode: '2v2' } });
    expect(h.last('a', 'error')!.text).toContain('뒷자리');
  });
});

describe('온라인 대기실', () => {
  function lobby() {
    const inbox = new Map<string, LobbyOut[]>();
    const created: string[] = [];
    let n = 0;
    const core = new LobbyCore({
      send: (c, m) => (inbox.get(c) ?? inbox.set(c, []).get(c)!).push(structuredClone(m)),
      createRoom: async (info) => (created.push(info.title), true),
      now: () => 10_000 + n++ * 1_000,
      randomId: () => `room${created.length}`,
    });
    const last = <T extends LobbyOut['t']>(c: string, t: T) => [...(inbox.get(c) ?? [])].reverse().find((m) => m.t === t) as Extract<LobbyOut, { t: T }> | undefined;
    return { core, last, created };
  }

  it('접속자 목록·전체 채팅·귓속말', async () => {
    const l = lobby();
    l.core.join('a', '아린');
    l.core.join('b', '아린');
    expect(l.last('b', 'welcome')!.name).toBe('아린2');
    expect(l.last('a', 'users')!.users).toEqual(['아린', '아린2']);
    await l.core.message('a', { t: 'chat', text: '  안녕하세요 ' });
    expect(l.last('b', 'chat')!.line).toMatchObject({ from: '아린', text: '안녕하세요' });
    await l.core.message('b', { t: 'chat', text: '쉿', to: '아린' });
    expect(l.last('a', 'chat')!.line).toMatchObject({ from: '아린2', to: '아린', text: '쉿' });
    await l.core.message('b', { t: 'chat', text: '누구?', to: '없는사람' });
    expect(l.last('b', 'error')!.text).toContain('없습니다');
    l.core.leave('b');
    expect(l.last('a', 'users')!.users).toEqual(['아린']);
  });

  it('방으로 부르기: 있는 방·있는 사람만, 비밀방은 비밀번호도 함께', async () => {
    const l = lobby();
    l.core.join('a', '아린');
    l.core.join('b', '보람');
    const room = { id: 'r9', number: 9, title: '같이 해요', mapName: '', mode: '개인전', players: 1, max: 6, cap: null, rule: '정식전', status: 'waiting' as const, locked: false };
    await l.core.message('a', { t: 'invite', to: '보람', roomId: 'r9' });
    expect(l.last('a', 'error')!.text).toContain('방을 찾지');
    l.core.report('r9', room);
    await l.core.message('a', { t: 'invite', to: '없는사람', roomId: 'r9' });
    expect(l.last('a', 'error')!.text).toContain('없습니다');
    await l.core.message('a', { t: 'invite', to: '보람', roomId: 'r9', password: '1234' });
    expect(l.last('b', 'invite')).toEqual({ t: 'invite', from: '아린', roomId: 'r9', number: 9, title: '같이 해요' });
    l.core.report('r9', { ...room, locked: true });
    await l.core.message('a', { t: 'invite', to: '보람', roomId: 'r9', password: '1234' });
    expect(l.last('a', 'error')!.text).toContain('잠시 뒤');
    await l.core.message('a', { t: 'chat', text: '잠깐' });
    await l.core.message('a', { t: 'invite', to: '보람', roomId: 'r9', password: '1234' });
    expect(l.last('b', 'invite')!.password).toBe('1234');
  });

  it('대표 칭호: 아는 칭호만 이름 옆에 붙어 접속자·방 자리에 보임', async () => {
    const l = lobby();
    l.core.join('a', '아린', 'first-light');
    l.core.join('b', '보람', '가짜칭호');
    expect(l.last('a', 'users')!.badges).toEqual({ 아린: '첫 등불' });
    expect(l.last('b', 'welcome')!.badges).toEqual({ 아린: '첫 등불' });
    // 다시 들어오며 칭호를 바꾸면 모두에게 알림
    l.core.join('b', '보람', 'veteran');
    expect(l.last('a', 'users')!.badges).toEqual({ 아린: '첫 등불', 보람: '백전노장' });
    const h = harness();
    h.room.join('x', '아린', '', 'oil-baron');
    h.room.join('y', '보람', '');
    const seats = h.last('y', 'room')!.room.seats;
    expect(seats.find((s) => s.name === '아린')!.badge).toBe('등유 부자');
    expect(seats.find((s) => s.name === '보람')!.badge).toBeUndefined();
  });

  it('채팅·이름·방 제목의 욕설은 서버가 ＊로 가려서 모두에게 같게 보냄', async () => {
    const l = lobby();
    l.core.join('a', '병신');
    expect(l.last('a', 'welcome')!.name).toBe('＊＊');
    l.core.join('b', '보람');
    await l.core.message('b', { t: 'chat', text: '아 씨발 졌다' });
    expect(l.last('a', 'chat')!.line.text).toBe('아 ＊＊ 졌다');
    await l.core.message('b', { t: 'chat', text: '시발점에서 출발' });
    expect(l.last('a', 'chat')!.line.text).toBe('시발점에서 출발');
    await l.core.message('b', { t: 'create', title: '지랄 방', password: '씨발' });
    expect(l.created.at(-1)).toBe('＊＊ 방');
    const h = harness();
    h.room.join('x', '아린', '');
    h.room.join('y', '보람', '');
    h.room.message('y', { t: 'chat', text: 'ㅅㅂ 진짜' });
    expect(h.last('x', 'chat')!.line.text).toBe('＊＊ 진짜');
  });

  it('방 만들기 → 방 보고로 목록에 뜨고, 빠른 입장은 들어갈 수 있는 방으로', async () => {
    const l = lobby();
    l.core.join('a', '아린');
    l.core.join('b', '보람');
    await l.core.message('a', { t: 'create', title: '초보 환영' });
    expect(l.created).toEqual(['초보 환영']);
    const go = l.last('a', 'go')!;
    l.core.report(go.roomId, { id: go.roomId, number: 1, title: '초보 환영', mapName: 'x', mode: '개인전', players: 1, max: 6, cap: null, rule: '정식전', status: 'waiting', locked: false });
    expect(l.last('b', 'rooms')!.rooms.map((r) => r.title)).toEqual(['초보 환영']);
    await l.core.message('b', { t: 'quick' });
    expect(l.last('b', 'go')!.roomId).toBe(go.roomId);
    // 방장이 보람을 내보냈으면 빠른 입장은 그 방을 고르지 않고 새 방을 만듦
    l.core.report(go.roomId, { id: go.roomId, number: 1, title: '초보 환영', mapName: 'x', mode: '개인전', players: 1, max: 6, cap: null, rule: '정식전', status: 'waiting', locked: false }, ['b']);
    await l.core.message('b', { t: 'quick' });
    expect(l.created.at(-1)).toBe('보람의 방');
    l.core.report(go.roomId, null);
    expect(l.last('b', 'rooms')!.rooms).toEqual([]);
    // 들어갈 방이 없으면 새로 만듦
    await l.core.message('b', { t: 'quick' });
    expect(l.created.at(-1)).toBe('보람의 방');
  });

  it('빠른 입장은 친구가 있는 방을 먼저 [제안]', async () => {
    const l = lobby();
    l.core.join('c', '채원');
    const room = (id: string, number: number, players: number, names: string[]) =>
      l.core.report(id, { id, number, title: `방${number}`, mapName: 'x', mode: '개인전', players, max: 6, cap: null, rule: '정식전', status: 'waiting', locked: false, names });
    room('r1', 1, 3, ['가', '나', '다']);
    room('r2', 2, 1, ['달빛']);
    await l.core.message('c', { t: 'quick' });
    expect(l.last('c', 'go')!.roomId).toBe('r1');
    await l.core.message('c', { t: 'quick', friends: ['달빛'] });
    expect(l.last('c', 'go')!.roomId).toBe('r2');
    // 이상한 값은 무시
    await l.core.message('c', { t: 'quick', friends: [3 as unknown as string] });
    expect(l.last('c', 'go')!.roomId).toBe('r1');
  });
});

describe('주고받는 글', () => {
  it('글자 다듬기·크기 제한', () => {
    expect(cleanText('  이름\u0000​  ', 12)).toBe('이름');
    expect(cleanText('가'.repeat(30), 12)).toHaveLength(12);
    expect(cleanText(5, 12)).toBe('');
    expect(parseMessage('{"t":"chat","text":"a"}')).toEqual({ t: 'chat', text: 'a' });
    expect(parseMessage('{"x":1}')).toBeNull();
    expect(parseMessage('x'.repeat(20_000))).toBeNull();
  });
});
