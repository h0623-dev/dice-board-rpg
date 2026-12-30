import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM, Rng, SEAT_NAMES, autoFormation, botAction, applyAction, createGame, formationProblems, type RoomSettings } from '../src/rules';
import type { RoomView, SeatView } from '../src/net/protocol';
import { company, newcomers, waitingAlone, warmGame, watchWords } from '../src/game/waitGame';

const seat = (i: number, more: Partial<SeatView> = {}): SeatView => ({ kind: 'empty', name: SEAT_NAMES[i], units: [], side: i % 2, ready: false, connected: true, you: false, host: false, ...more });
const units = autoFormation(new Rng(5), DEFAULT_ROOM.summonCap);
const me = seat(0, { kind: 'human', name: '나', you: true, host: true, units });

function room(others: Partial<SeatView>[] = [], settings: Partial<RoomSettings> = {}, phase: RoomView['phase'] = 'waiting'): RoomView {
  const seats = SEAT_NAMES.map((_, i) => (i === 0 ? me : seat(i, others[i - 1])));
  return { id: 'r', number: 7, title: '방', settings: { ...DEFAULT_ROOM, ...settings }, seats, phase, locked: false };
}
const guest = (name: string, more: Partial<SeatView> = {}): Partial<SeatView> => ({ kind: 'human', name, ...more });

describe('기다리며 봇과 두기', () => {
  it('혼자면 빈자리를 봇으로 채워 4명, 방의 맵·룰 그대로', () => {
    const v = room([], { mapId: DEFAULT_ROOM.mapId, noBattle: true });
    const g = warmGame(v, 123);
    expect(g.config.players.length).toBe(4);
    expect(g.humans).toEqual([0]);
    expect(g.config.players[0]).toMatchObject({ name: '나', units });
    expect(g.config.map.id).toBe(v.settings.mapId);
    expect(g.config.noBattle).toBe(true);
    // 끝까지 두어도 탈이 없음
    let st = createGame(g.config).state;
    for (let i = 0; i < 3000 && st.pending.kind !== 'over'; i++) st = applyAction(st, botAction(st)).state;
    expect(st.pending.kind).toBe('over');
  });

  it('넣어 둔 봇은 그 편성으로, 넷이 넘으면 넘는 대로', () => {
    const bots = [1, 2, 3, 4, 5].map((k) => ({ kind: 'bot' as const, units: autoFormation(new Rng(k), DEFAULT_ROOM.summonCap) }));
    const g = warmGame(room(bots), 9);
    expect(g.config.players.length).toBe(6);
    expect(g.config.players[3].units).toEqual(bots[2].units);
    expect(warmGame(room([{}, {}, bots[0]]), 9).config.players.length).toBe(4);
  });

  it('팀전이면 그 인원과 내 편 그대로', () => {
    const v = room([], { mode: '2v2' });
    v.seats[0] = { ...me, side: 1 };
    v.seats[1] = seat(1, { side: 0 });
    v.seats[2] = seat(2, { side: 1 });
    v.seats[3] = seat(3, { side: 0 });
    expect(warmGame(v, 4).config.players.map((p) => p.alliance)).toEqual([1, 0, 1, 0]);
    expect(warmGame(room([], { mode: '3v3' }), 4).config.players.length).toBe(6);
  });

  it('편성이 비었거나 맞지 않으면 가진 카드로 새로 짬', () => {
    const v = room();
    v.seats[0] = { ...me, units: [] };
    const mine = warmGame(v, 8).config.players[0].units;
    expect(mine.length).toBeGreaterThan(0);
    expect(formationProblems(mine, v.settings.summonCap)).toEqual([]);
    // 가지지 않은 카드로 짠 편성도 새로
    const own = new Set(autoFormation(new Rng(77), v.settings.summonCap).flatMap((u) => u.members.map((m) => m.chessman)));
    const forced = warmGame(room(), 8, own).config.players[0].units;
    expect(forced.length).toBeGreaterThan(0);
    expect(forced.every((u) => u.members.every((m) => own.has(m.chessman)))).toBe(true);
  });
});

describe('방 소식', () => {
  it('혼자인지, 누가 있는지 (봇·끊긴 사람은 빼고)', () => {
    expect(waitingAlone(room([{ kind: 'bot' }]))).toBe(true);
    expect(waitingAlone(room([guest('하늘')]))).toBe(false);
    expect(waitingAlone(room([], {}, 'playing'))).toBe(false);
    expect(waitingAlone(null)).toBe(false);
    expect(company(room([guest('하늘'), guest('미루', { connected: false }), { kind: 'bot' }])).map((s) => s.name)).toEqual(['하늘']);
  });

  it('들어오면 밝게, 모두 준비하면 그렇게 알림', () => {
    expect(watchWords(room(), 'open')).toEqual({ text: '7번 방 열어 둠 · 기다리는 중', hot: false });
    expect(watchWords(room([guest('하늘')]), 'open')).toEqual({ text: '하늘 님 들어옴 · 방으로 ▶', hot: true });
    expect(watchWords(room([guest('하늘', { ready: true }), guest('미루')]), 'open').text).toBe('하늘 님 외 1명 들어옴 · 방으로 ▶');
    expect(watchWords(room([guest('하늘', { ready: true })]), 'open')).toEqual({ text: '하늘 님 준비 완료 · 방으로 ▶', hot: true });
  });

  it('처음부터 함께 있던 사람은 새로 온 것이 아님', () => {
    const v = room([guest('하늘'), guest('미루')]);
    expect(watchWords(v, 'open', new Set(['하늘', '미루']))).toEqual({ text: '방에 3명 · 방으로 ▶', hot: false });
    expect(watchWords(v, 'open', new Set(['하늘'])).text).toBe('미루 님 들어옴 · 방으로 ▶');
  });

  it('끊기면 끊겼다고', () => {
    expect(watchWords(room(), 'retrying').hot).toBe(false);
    expect(watchWords(room([guest('하늘')]), 'retrying').text).toContain('다시 붙는 중');
    expect(watchWords(room(), 'closed').text).toContain('끊겼어요');
  });

  it('새로 들어온 사람만 알림 (첫 소식·판 도중은 빼고)', () => {
    expect(newcomers(null, room([guest('하늘')]))).toEqual([]);
    expect(newcomers(room(), room([guest('하늘'), { kind: 'bot' }]))).toEqual(['하늘']);
    expect(newcomers(room([guest('하늘')]), room([guest('하늘')]))).toEqual([]);
    expect(newcomers(room(), room([guest('하늘')], {}, 'playing'))).toEqual([]);
  });
});
