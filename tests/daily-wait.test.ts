import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 못 올린 오늘의 도전 기록 보관 (src/game/dailyWait.ts)과 온라인 다시 붙기 (src/game/net.ts)
const kept = new Map<string, string>();
let full = false;
vi.stubGlobal('localStorage', {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full && k === 'dbr-daily-wait') throw new Error('자리가 없음');
    kept.set(k, v);
  },
  removeItem: (k: string) => void kept.delete(k),
});

class FakeSocket {
  static OPEN = 1;
  static CLOSED = 3;
  static all: FakeSocket[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send() {}
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  drop(code = 1006, reason = '') {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }
}
vi.stubGlobal('WebSocket', FakeSocket);
const heard: Record<string, () => void> = {};
vi.stubGlobal('window', { addEventListener: (k: string, fn: () => void) => void (heard[k] = fn) });
vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible', title: '' });
vi.stubGlobal('location', { hostname: 'localhost', search: '', href: 'http://localhost/', pathname: '/', hash: '' });

const { lateText, onLateNote, parseWaiting, putWaiting, sendWaiting, submitDaily, takeLateNotes, waitingOf } = await import('../src/game/dailyWait');
const { LobbySession, RoomSession, findTrouble } = await import('../src/game/net');
const { linkWords } = await import('../src/game/linkPanel');

const today = new Date().toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const w = (day: string, rank: number, turns: number) => ({ day, name: '아린', rank, turns, actions: [{ type: 'roll' }] as never });
const board = (place: number) => new Response(JSON.stringify({ day: today, rows: [], total: 5, mine: { place, name: '아린', rank: 1, turns: 20 }, got: { rank: 1, turns: 20 } }));
const down = () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => {
  kept.clear();
  full = false;
  takeLateNotes();
});
afterEach(() => vi.useRealTimers());

describe('못 올린 도전 기록', () => {
  it('날마다 가장 좋은 것 하나만, 날이 지난 것과 모양이 틀린 것은 버림', () => {
    let list = putWaiting([], w(today, 2, 30));
    list = putWaiting(list, w(today, 2, 31));
    expect(list[0].turns).toBe(30);
    list = putWaiting(putWaiting(list, w(today, 1, 40)), w(yesterday, 3, 20));
    expect(list.map((x) => [x.day, x.rank])).toEqual([[yesterday, 3], [today, 1]]);
    const raw = JSON.stringify([...list, w('2020-01-01', 1, 1), { day: today }, null, { ...w(today, 1, 1), actions: [] }]);
    expect(parseWaiting(raw, Date.now())).toHaveLength(2);
    expect(parseWaiting('깨진 글', Date.now())).toEqual([]);
    expect(parseWaiting(null, Date.now())).toEqual([]);
  });

  it('닿지 않으면 보관하고, 이어지면 올린 뒤 지움', async () => {
    vi.stubGlobal('fetch', vi.fn(down));
    expect((await submitDaily(w(today, 1, 20))).kind).toBe('waiting');
    expect(waitingOf(today)).toMatchObject({ rank: 1, turns: 20 });
    // 더 나쁜 기록이 와도 보관한 것은 그대로
    await submitDaily(w(today, 3, 9));
    expect(waitingOf(today)?.rank).toBe(1);
    const ok = vi.fn(async (_url: string, _init?: RequestInit) => board(2));
    vi.stubGlobal('fetch', ok);
    const [r] = await sendWaiting();
    expect(r.kind).toBe('sent');
    expect(JSON.parse(String(ok.mock.calls[0][1]?.body))).toMatchObject({ day: today, name: '아린', actions: [{ type: 'roll' }] });
    expect(lateText(r)).toContain('2번째 / 5명');
    expect(waitingOf(today)).toBeNull();
    expect(kept.has('dbr-daily-wait')).toBe(false);
    expect(await sendWaiting()).toEqual([]);
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('올리는 중에 창을 닫아도 남아 있음 (먼저 보관하고 올림)', async () => {
    let answer: (r: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (answer = r))));
    const going = submitDaily(w(today, 1, 20));
    await new Promise((r) => setTimeout(r, 5));
    expect(waitingOf(today)).not.toBeNull();
    answer(board(1));
    expect((await going).kind).toBe('sent');
    expect(waitingOf(today)).toBeNull();
  });

  it('서버가 받아 보고 거절한 것은 까닭을 알리고 버림', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: '봇 차례 기록이 맞지 않습니다' }), { status: 400 })));
    const r = await submitDaily(w(today, 1, 20));
    expect(r).toMatchObject({ kind: 'refused', why: '봇 차례 기록이 맞지 않습니다' });
    expect(waitingOf(today)).toBeNull();
  });

  it('서버가 오류 쪽(글 모양이 다름)을 주면 닿지 않은 것으로 봄', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>오류</html>', { status: 502 })));
    expect((await submitDaily(w(today, 1, 20))).kind).toBe('waiting');
  });

  it('보관할 수 없는 기기면 그대로 올리고, 닿지 않으면 못 올렸다고 알림', async () => {
    full = true;
    vi.stubGlobal('fetch', vi.fn(async () => board(1)));
    expect((await submitDaily(w(today, 1, 20))).kind).toBe('sent');
    vi.stubGlobal('fetch', vi.fn(down));
    expect((await submitDaily(w(today, 1, 20))).kind).toBe('refused');
  });

  it('오늘 것을 올릴 때 어제 것도 함께 올라가면 따로 알림', async () => {
    vi.stubGlobal('fetch', vi.fn(down));
    await submitDaily(w(yesterday, 2, 25));
    vi.stubGlobal('fetch', vi.fn(async () => board(4)));
    let told = 0;
    const off = onLateNote(() => told++);
    expect(await submitDaily(w(today, 1, 20))).toMatchObject({ day: today, kind: 'sent' });
    off();
    expect(told).toBe(1);
    const notes = takeLateNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain(`${Number(yesterday.slice(8))}일`);
    expect(takeLateNotes()).toEqual([]);
  });
});

describe('끊긴 연결', () => {
  const lastSocket = () => FakeSocket.all[FakeSocket.all.length - 1];

  it('대기실은 몇 번 해 보고 그만두지만, 인터넷이 이어지면 바로 다시 붙음', () => {
    vi.useFakeTimers();
    const s = new LobbySession('아린');
    for (let i = 0; i < 6; i++) {
      lastSocket().drop();
      expect(s.status).toBe('retrying');
      vi.advanceTimersByTime(8000);
    }
    lastSocket().drop();
    expect(s.status).toBe('closed');
    expect(s.refused).toBe('');
    const n = FakeSocket.all.length;
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all.length).toBe(n);
    heard.online();
    expect(FakeSocket.all.length).toBe(n + 1);
    lastSocket().open();
    expect(s.status).toBe('open');
    // 붙어 있으면 아무 일도 없음
    heard.online();
    expect(FakeSocket.all.length).toBe(n + 1);
    s.close();
    heard.online();
    expect(FakeSocket.all.length).toBe(n + 1);
  });

  it('기다리는 중에 이어지면 바로 붙고, 예약해 둔 것이 또 붙지 않음', () => {
    vi.useFakeTimers();
    const s = new LobbySession('아린');
    lastSocket().open();
    lastSocket().onmessage?.({ data: JSON.stringify({ t: 'users', users: ['아린', '보람'] }) });
    expect(s.users).toHaveLength(2);
    lastSocket().drop();
    expect(s.users).toEqual([]); // 끊긴 동안 옛 접속자를 보여 주지 않음
    const n = FakeSocket.all.length;
    heard.online();
    lastSocket().open();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all.length).toBe(n + 1);
    s.close();
  });

  it('다른 창에서 접속해 서버가 닫았으면 다시 붙지 않음 (두 창이 서로 빼앗지 않게)', () => {
    const s = new LobbySession('아린');
    lastSocket().open();
    lastSocket().drop(4000, '새 연결');
    expect([s.status, s.refused]).toEqual(['closed', '새 연결']);
    const n = FakeSocket.all.length;
    heard.online();
    expect(FakeSocket.all.length).toBe(n);
  });

  it('한 번 들어갔던 방은 그만두지 않고 계속 다시 붙고, 들어간 적 없는 방은 그만둠', () => {
    vi.useFakeTimers();
    const s = new RoomSession('abc123', '아린');
    lastSocket().open();
    for (let i = 0; i < 12; i++) {
      lastSocket().drop();
      expect(s.status).toBe('retrying');
      vi.advanceTimersByTime(15_000);
    }
    s.close();
    const t = new RoomSession('abc123', '아린');
    for (let i = 0; i < 7; i++) {
      lastSocket().drop();
      vi.advanceTimersByTime(8000);
    }
    expect(t.status).toBe('closed');
  });

  it('까닭 가리기: 인터넷 / 서버 / 대기실 연결만', async () => {
    const net = (server: boolean, home: boolean) => vi.fn(async (url: string) => ((url.includes('/health') ? server : home) ? new Response('ok') : down()));
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('fetch', net(true, true));
    expect(await findTrouble()).toBe('socket');
    vi.stubGlobal('fetch', net(false, true));
    expect(await findTrouble()).toBe('server');
    vi.stubGlobal('fetch', net(false, false));
    expect(await findTrouble()).toBe('offline');
    vi.stubGlobal('navigator', { onLine: false });
    expect(await findTrouble()).toBe('offline');
  });

  it('안내 글: 까닭마다 다르고, 새 버전과 다른 창 접속이 먼저', () => {
    const t = (...a: Parameters<typeof linkWords>) => linkWords(...a).title;
    expect(t('connecting', null)).toContain('연결하는 중');
    expect(new Set([t('closed', 'offline'), t('closed', 'server'), t('closed', 'socket'), t('closed', null)]).size).toBe(4);
    expect(t('closed', 'server', { fresh: true })).toContain('새 버전');
    expect(t('closed', 'server', { fresh: true, refused: '새 연결' })).toContain('다른 창');
    expect(linkWords('retrying', 'server').lines.join()).toContain('저절로 다시 붙는 중');
    expect(linkWords('closed', 'server').lines.join()).toContain('다시 연결');
  });
});
