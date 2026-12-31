// 온라인 대전 서버: 클라우드플레어 작업자가 주소를 나눠 주고, 지속 객체가 대기실(하나)과 방(방마다 하나)을 맡음.
// 실제 규칙은 src/net/*-core.ts (플랫폼과 무관, 테스트는 tests/net.test.ts).
import { DurableObject } from 'cloudflare:workers';
import { LobbyCore } from '../../src/net/lobby-core';
import { RoomCore } from '../../src/net/room-core';
import { AccountCore, GOOGLE_CERTS_URL, GOOGLE_CLIENT_ID, accountKey, splitSession, verifyGoogleAccessToken, verifyGoogleIdToken, type GoogleKey } from '../../src/net/account';
import { TRANSFER_BYTES, TRANSFER_CODE, TRANSFER_TTL, checkTransfer, codeFrom, normalizeCode, parseTransferIndex, pruneTransfers } from '../../src/net/transfer';
import { GIFT_MAX, GIFT_TTL, checkGift, parseGift } from '../../src/net/gift';
import { WATCH_ID, checkSharedReplay, parseSharedIndex, pruneShared } from '../../src/net/shared-replay';
import { addEntry, boardView, clientAt, dayAccepted, parseBoard, replayKey, verifyDaily } from '../../src/net/daily-board';
import { COMPLAINT_REASONS, blockedClient, pruneComplaints, type Complaint } from '../../src/net/complaint';
import { nextExpiry, parseMeets, pruneMeets, type Pledge } from '../../src/net/meet';
import { NAME_MAX, TITLE_MAX, cleanChat, cleanText, parseMessage, type LobbyIn, type RoomIn, type RoomSummary } from '../../src/net/protocol';

export interface Env {
  LOBBY: DurableObjectNamespace<Lobby>;
  ROOM: DurableObjectNamespace<Room>;
  ACCOUNT: DurableObjectNamespace<Account>;
  /** 구글 클라이언트 아이디를 바꿀 때 (비어 있으면 src/net/account.ts의 값) */
  GOOGLE_CLIENT_ID?: string;
  /** 들어온 신고를 볼 때 쓰는 운영자 열쇠 (클라우드플레어 비밀 값. 없으면 신고 보기 주소가 닫혀 있음) */
  OPERATOR_KEY?: string;
  /** 온라인을 막은 기기 번호의 앞 6자 이상을 쉼표로 (신고 보기에 나오는 값) */
  BLOCKED_CLIENTS?: string;
  /** 내 컴퓨터 시험용 공개 열쇠 (wrangler dev --var로만 넣음. 공개 서버에는 없음) */
  TEST_GOOGLE_JWKS?: string;
}

const HEADERS = { 'access-control-allow-origin': '*', 'content-type': 'text/plain; charset=utf-8' };
const CLIENT_ID = /^[A-Za-z0-9_-]{8,40}$/;
const ROOM_ID = /^[a-z0-9]{6,20}$/;
/** 판 기록 크기 상한 (한 판은 보통 수십 KB) */
const DAILY_BODY_MAX = 400_000;

function json(v: unknown, status = 200): Response {
  return new Response(JSON.stringify(v), { status, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8' } });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/' || url.pathname === '/health') return new Response('ok', { headers: HEADERS });
    if (url.pathname === '/lobby' || url.pathname === '/meets' || url.pathname === '/daily' || url.pathname === '/daily/replay' || url.pathname === '/replay' || url.pathname === '/move' || url.pathname === '/gift') return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(req);
    if (url.pathname.startsWith('/account/')) return account(req, url, env);
    if (url.pathname === '/complaints') return complaints(req, env);
    const m = url.pathname.match(/^\/room\/([^/]+)$/);
    if (m && ROOM_ID.test(m[1])) return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
    return new Response('없는 주소', { status: 404, headers: HEADERS });
  },
};

/** 들어온 신고 보기 [제안 2026-12-31]: 운영자 열쇠를 머리말(authorization)에 넣은 사람만. scripts/complaints.ts가 부름 */
async function complaints(req: Request, env: Env): Promise<Response> {
  if (!env.OPERATOR_KEY || env.OPERATOR_KEY.length < 16) return new Response('없는 주소', { status: 404, headers: HEADERS });
  const hash = async (v: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const [a, b] = await Promise.all([hash(`Bearer ${env.OPERATOR_KEY}`), hash(req.headers.get('authorization') ?? '')]);
  // 걸린 시간으로 열쇠를 짐작하지 못하게 끝까지 견줌
  if (a.reduce((d, x, i) => d | (x ^ b[i]), 0) !== 0) return json({ error: '열쇠가 맞지 않습니다' }, 401);
  return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch('https://lobby/complaints');
}

/** 웹소켓 연결 받기: 주소의 client(기기 번호)·name을 검사 */
function accept(req: Request, env: Env): { client: string; name: string; badge: string; card: string; socket: WebSocket; response: Response } | Response {
  if (req.headers.get('upgrade') !== 'websocket') return new Response('웹소켓으로 연결해 주세요', { status: 426, headers: HEADERS });
  const url = new URL(req.url);
  const client = url.searchParams.get('client') ?? '';
  if (!CLIENT_ID.test(client)) return new Response('기기 번호가 올바르지 않습니다', { status: 400, headers: HEADERS });
  const pair = new WebSocketPair();
  const [mine, theirs] = [pair[1], pair[0]];
  mine.accept();
  // 운영자가 막은 기기: 연결은 받되 까닭을 알려 주고 바로 닫음 (게임이 그 글을 보여 줌)
  if (blockedClient(client, env.BLOCKED_CLIENTS)) {
    mine.close(4003, '운영자가 온라인 이용을 막은 기기예요');
    return new Response(null, { status: 101, webSocket: theirs });
  }
  return { client, name: cleanText(url.searchParams.get('name'), NAME_MAX), badge: cleanText(url.searchParams.get('badge'), 40), card: cleanText(url.searchParams.get('card'), 120), socket: mine, response: new Response(null, { status: 101, webSocket: theirs }) };
}

function send(ws: WebSocket | undefined, msg: unknown): void {
  try {
    ws?.send(JSON.stringify(msg));
  } catch {
    /* 이미 닫힘 */
  }
}

// ─── 대기실 (하나) ──────────────────────────────────────

export class Lobby extends DurableObject<Env> {
  private sockets = new Map<string, WebSocket>();
  private core = new LobbyCore({
    send: (c, m) => send(this.sockets.get(c), m),
    createRoom: async (info) => {
      const stub = this.env.ROOM.get(this.env.ROOM.idFromName(info.id));
      const res = await stub.fetch('https://room/init', { method: 'POST', body: JSON.stringify(info) });
      return res.ok;
    },
    now: () => Date.now(),
    randomId: () => crypto.randomUUID().replace(/-/g, '').slice(0, 12),
    saveMeets: (list) => void this.storeMeets(list),
    saveComplaint: (c) => void this.keepComplaint(c),
  });

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // 모임 시간 약속은 대기실이 잠들었다 깨도 남음
    void ctx.blockConcurrencyWhile(async () => {
      this.core.meets = parseMeets(await ctx.storage.get('meets'), Date.now());
      // 30일 지난 신고는 깨어날 때마다 지움
      const old = await ctx.storage.get('complaints');
      const keep = pruneComplaints(old, Date.now());
      if (Array.isArray(old) && keep.length !== old.length) await ctx.storage.put('complaints', keep);
    });
  }

  private async keepComplaint(c: Complaint): Promise<void> {
    await this.ctx.storage.put('complaints', pruneComplaints([...pruneComplaints(await this.ctx.storage.get('complaints'), Date.now()), c], Date.now()));
  }

  /** 모임 시간 약속을 적고, 가장 이른 약속이 지나는 때에 깨어나게 해 둠 */
  private async storeMeets(list: Pledge[]): Promise<void> {
    const store = this.ctx.storage;
    const next = nextExpiry(list);
    if (next === null) await Promise.all([store.delete('meets'), store.deleteAlarm()]);
    else await Promise.all([store.put('meets', list), store.setAlarm(next)]);
  }

  /** 지난 약속은 그때 바로 지움 (개인정보 처리방침에 적은 대로) */
  async alarm(): Promise<void> {
    this.core.meets = pruneMeets(this.core.meets, Date.now());
    await this.storeMeets(this.core.meets);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/report' && req.method === 'POST') {
      const v = (await req.json()) as { id: string; summary: RoomSummary | null; banned?: unknown };
      const banned = Array.isArray(v.banned) ? v.banned.filter((x): x is string => typeof x === 'string').slice(0, 100) : [];
      this.core.report(v.id, v.summary, banned);
      return new Response('ok');
    }
    // 방 객체가 넘겨 준 신고, 운영자의 신고 보기 (둘 다 바깥 주소로는 바로 못 옴)
    if (url.pathname === '/complaint' && req.method === 'POST') {
      await this.keepComplaint((await req.json()) as Complaint);
      return new Response('ok');
    }
    if (url.pathname === '/complaints') {
      const list = pruneComplaints(await this.ctx.storage.get('complaints'), Date.now());
      return json({ list: list.reverse().map((c) => ({ ...c, client: c.client.slice(0, 6), reason: COMPLAINT_REASONS[c.reason] })) });
    }
    if (url.pathname === '/daily' || url.pathname === '/daily/replay') return this.daily(req, url);
    // 모임 시간 [제안 2026-12-30]: GET /meets?client= → {meets} (처음 화면에서 보려고)
    if (url.pathname === '/meets') return json({ meets: this.core.meetsFor(url.searchParams.get('client') ?? '') });
    if (url.pathname === '/replay') return this.sharedReplay(req, url);
    if (url.pathname === '/move') return this.move(req, url);
    if (url.pathname === '/gift') return this.gift(req);
    const a = accept(req, this.env);
    if (a instanceof Response) return a;
    const { client, name, badge, socket } = a;
    // 같은 기기가 새로 연결하면 앞 연결은 닫음 (나간 것으로 치지 않음)
    const old = this.sockets.get(client);
    this.sockets.set(client, socket);
    if (old) old.close(4000, '새 연결');
    this.core.join(client, name, badge);
    socket.addEventListener('message', (ev) => {
      const msg = parseMessage(ev.data);
      if (msg) void this.core.message(client, msg as unknown as LobbyIn);
    });
    const gone = () => {
      if (this.sockets.get(client) !== socket) return;
      this.sockets.delete(client);
      this.core.leave(client);
    };
    socket.addEventListener('close', gone);
    socket.addEventListener('error', gone);
    return a.response;
  }

  /** 판 다시보기 주소 공유 [제안]: POST /replay {record} → {id}, GET /replay?id= → {record} */
  async sharedReplay(req: Request, url: URL): Promise<Response> {
    const store = this.ctx.storage;
    if (req.method === 'GET') {
      const id = url.searchParams.get('id') ?? '';
      if (!WATCH_ID.test(id)) return json({ error: '다시보기 번호가 올바르지 않습니다' }, 400);
      const record = await store.get(`rep:${id}`);
      if (!record) return json({ error: '없거나 기간(7일)이 지난 다시보기입니다' }, 404);
      return json({ record });
    }
    if (req.method !== 'POST') return json({ error: '없는 방법' }, 405);
    const raw = await req.text();
    if (raw.length > DAILY_BODY_MAX) return json({ error: '판 기록이 너무 큽니다' }, 413);
    let v: { record?: unknown };
    try {
      v = JSON.parse(raw);
    } catch {
      return json({ error: '글 모양이 틀렸습니다' }, 400);
    }
    const r = checkSharedReplay(v.record);
    if (typeof r === 'string') return json({ error: r }, 400);
    const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => alphabet[b % 36]).join('');
    const now = Date.now();
    const { keep, drop } = pruneShared([...parseSharedIndex(await store.get('rep-index')), { id, at: now }], now);
    await store.put(`rep:${id}`, r);
    await store.put('rep-index', keep);
    if (drop.length) await store.delete(drop.slice(0, 128).map((x) => `rep:${x}`));
    return json({ id });
  }

  /** 기록을 다른 기기로 옮기기 [제안]: POST /move {data} → {code}, GET /move?code= → {data} (24시간 동안) */
  async move(req: Request, url: URL): Promise<Response> {
    const store = this.ctx.storage;
    if (req.method === 'GET') {
      const code = url.searchParams.get('code') ?? '';
      if (!TRANSFER_CODE.test(code)) return json({ error: '코드는 8자예요 (영문·숫자)' }, 400);
      const index = parseTransferIndex(await store.get('move-index'));
      const item = index.find((x) => x.code === code);
      const data = item ? await store.get(`move:${code}`) : undefined;
      if (!item || !data || Date.now() - item.at > TRANSFER_TTL) return json({ error: '없거나 24시간이 지난 코드예요' }, 404);
      return json({ data });
    }
    if (req.method !== 'POST') return json({ error: '없는 방법' }, 405);
    const raw = await req.text();
    if (raw.length > TRANSFER_BYTES + 10_000) return json({ error: '기록이 너무 큽니다' }, 413);
    let v: { data?: unknown };
    try {
      v = JSON.parse(raw);
    } catch {
      return json({ error: '글 모양이 틀렸습니다' }, 400);
    }
    const data = checkTransfer(v.data);
    if (typeof data === 'string') return json({ error: data }, 400);
    const now = Date.now();
    const index = parseTransferIndex(await store.get('move-index'));
    let code = codeFrom(crypto.getRandomValues(new Uint8Array(8)));
    while (index.some((x) => x.code === code)) code = codeFrom(crypto.getRandomValues(new Uint8Array(8)));
    const { keep, drop } = pruneTransfers([...index, { code, at: now }], now);
    await store.put(`move:${code}`, data);
    await store.put('move-index', keep);
    if (drop.length) await store.delete(drop.slice(0, 128).map((x) => `move:${x}`));
    return json({ code });
  }

  /**
   * 카드 선물 [개선]: POST /gift {card, from} → {code}. POST /gift {peek: 코드} → {card, from} (지우지 않음),
   * POST /gift {take: 코드} → {card, from} (받으면 바로 지움: 한 번만, 7일 동안).
   */
  async gift(req: Request): Promise<Response> {
    if (req.method !== 'POST') return json({ error: '없는 방법' }, 405);
    const raw = await req.text();
    if (raw.length > 2000) return json({ error: '선물이 너무 큽니다' }, 413);
    let v: { take?: unknown; peek?: unknown; card?: unknown; from?: unknown };
    try {
      v = JSON.parse(raw);
    } catch {
      return json({ error: '글 모양이 틀렸습니다' }, 400);
    }
    const store = this.ctx.storage;
    const now = Date.now();
    if (v.take !== undefined || v.peek !== undefined) {
      const raw = v.take ?? v.peek;
      const code = typeof raw === 'string' ? normalizeCode(raw) : '';
      if (!TRANSFER_CODE.test(code)) return json({ error: '코드는 8자예요 (영문·숫자)' }, 400);
      const g = parseGift(await store.get(`gift:${code}`), now);
      if (!g) return json({ error: '없거나 이미 받았거나 7일이 지난 코드예요' }, 404);
      if (v.take !== undefined) await store.delete(`gift:${code}`);
      return json({ card: g.card, from: g.from });
    }
    const g = checkGift(v, now);
    if (typeof g === 'string') return json({ error: g }, 400);
    const index = parseTransferIndex(await store.get('gift-index'));
    let code = codeFrom(crypto.getRandomValues(new Uint8Array(8)));
    while (index.some((x) => x.code === code)) code = codeFrom(crypto.getRandomValues(new Uint8Array(8)));
    const { keep, drop } = pruneTransfers([...index, { code, at: now }], now, GIFT_TTL, GIFT_MAX);
    await store.put(`gift:${code}`, g);
    await store.put('gift-index', keep);
    if (drop.length) await store.delete(drop.slice(0, 128).map((x) => `gift:${x}`));
    return json({ code });
  }

  /** GET /daily?day=&client= → 순위표. POST /daily {day, client, name, actions} → 확인 뒤 올리고 순위표 */
  async daily(req: Request, url: URL): Promise<Response> {
    const store = this.ctx.storage;
    if (req.method === 'GET' && url.pathname === '/daily/replay') {
      // 순위표 n번째 기록의 판 다시보기
      const day = url.searchParams.get('day') ?? '';
      if (!dayAccepted(day, Date.now())) return json({ error: '날짜가 올바르지 않습니다' }, 400);
      const board = parseBoard(await store.get(`daily:${day}`));
      const client = clientAt(board, Number(url.searchParams.get('place')));
      if (!client) return json({ error: '없는 순위입니다' }, 404);
      const actions = await store.get(replayKey(day, client));
      if (!Array.isArray(actions)) return json({ error: '이 기록은 판 기록이 남아 있지 않습니다' }, 404);
      const e = board.find((x) => x.client === client)!;
      return json({ name: e.name, rank: e.rank, turns: e.turns, actions });
    }
    if (req.method === 'GET') {
      const day = url.searchParams.get('day') ?? '';
      if (!dayAccepted(day, Date.now())) return json({ error: '날짜가 올바르지 않습니다' }, 400);
      const client = url.searchParams.get('client') ?? '';
      return json(boardView(day, parseBoard(await store.get(`daily:${day}`)), client));
    }
    if (req.method !== 'POST') return json({ error: '없는 방법' }, 405);
    const raw = await req.text();
    if (raw.length > DAILY_BODY_MAX) return json({ error: '판 기록이 너무 큽니다' }, 413);
    let v: { day?: unknown; client?: unknown; name?: unknown; actions?: unknown };
    try {
      v = JSON.parse(raw);
    } catch {
      return json({ error: '글 모양이 틀렸습니다' }, 400);
    }
    const day = typeof v.day === 'string' ? v.day : '';
    const client = typeof v.client === 'string' ? v.client : '';
    const name = cleanChat(v.name, NAME_MAX) || '손님';
    if (!dayAccepted(day, Date.now())) return json({ error: '오늘의 도전 날짜가 지났습니다' }, 400);
    if (!CLIENT_ID.test(client)) return json({ error: '기기 번호가 올바르지 않습니다' }, 400);
    const r = verifyDaily(day, name, v.actions);
    if (typeof r === 'string') return json({ error: r }, 400);
    const key = `daily:${day}`;
    const board = addEntry(parseBoard(await store.get(key)), { name, client, rank: r.rank, turns: r.turns, at: Date.now() });
    await store.put(key, board);
    // 이번 기록이 그 기기의 가장 좋은 기록으로 남았으면 판 기록도 저장 (다시보기용)
    const kept = board.find((x) => x.client === client);
    if (kept && kept.rank === r.rank && kept.turns === r.turns) await store.put(replayKey(day, client), v.actions);
    // 순위표 밖으로 밀려난 판 기록은 지움
    const listed = new Set(board.map((x) => replayKey(day, x.client)));
    const recs = await store.list({ prefix: `dailyrec:${day}:` });
    const out = [...recs.keys()].filter((k) => !listed.has(k));
    if (out.length) await store.delete(out.slice(0, 128));
    // 사흘 넘은 순위표와 판 기록은 지움
    const old = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (i + 3) * 86_400_000).toISOString().slice(0, 10));
    await store.delete(old.map((d) => `daily:${d}`));
    for (const d of old) {
      const keys = [...(await store.list({ prefix: `dailyrec:${d}:`, limit: 128 })).keys()];
      if (keys.length) await store.delete(keys);
    }
    return json({ ...boardView(day, board, client), got: r });
  }
}

// ─── 방 (방마다 하나) ───────────────────────────────────

export class Room extends DurableObject<Env> {
  private sockets = new Map<string, WebSocket>();
  private core: RoomCore | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/init' && req.method === 'POST') {
      const v = (await req.json()) as { id: string; number: number; title: string; password: string };
      if (!this.core) this.core = this.makeCore(v.id, v.number, cleanChat(v.title, TITLE_MAX), cleanText(v.password, NAME_MAX));
      return new Response('ok');
    }
    const a = accept(req, this.env);
    if (a instanceof Response) return a;
    const { client, name, socket } = a;
    if (!this.core) {
      send(socket, { t: 'denied', text: '없는 방이거나 이미 닫힌 방입니다' });
      socket.close(4004, '없는 방');
      return a.response;
    }
    const core = this.core;
    const old = this.sockets.get(client);
    this.sockets.set(client, socket);
    if (old) old.close(4000, '새 연결');
    core.join(client, name, cleanText(url.searchParams.get('pw'), NAME_MAX), a.badge, a.card);
    socket.addEventListener('message', (ev) => {
      const msg = parseMessage(ev.data);
      if (msg && this.core === core) core.message(client, msg as unknown as RoomIn);
    });
    // 1000 = 게임이 스스로 닫음(나가기). 나머지는 끊긴 것이라 방이 잠깐 기다림
    const gone = (meant: boolean) => {
      if (this.sockets.get(client) !== socket) return;
      this.sockets.delete(client);
      if (this.core === core) core.leave(client, meant);
    };
    socket.addEventListener('close', (ev) => gone(ev.code === 1000));
    socket.addEventListener('error', () => gone(false));
    return a.response;
  }

  private makeCore(id: string, number: number, title: string, password: string): RoomCore {
    const core: RoomCore = new RoomCore(id, number, title, password, {
      send: (c, m) => {
        const ws = this.sockets.get(c);
        send(ws, m);
        // 못 들어온 사람은 연결을 닫음
        if (m.t === 'denied' && ws) {
          this.sockets.delete(c);
          ws.close(4003, '입장 거절');
        }
      },
      report: (summary, banned = []) => {
        if (!summary && this.core === core) this.core = null; // 모두 나간 방은 닫음
        const lobby = this.env.LOBBY.get(this.env.LOBBY.idFromName('main'));
        this.ctx.waitUntil(lobby.fetch('https://lobby/report', { method: 'POST', body: JSON.stringify({ id, summary, banned }) }).then(() => undefined, () => undefined));
      },
      saveComplaint: (c) => {
        const lobby = this.env.LOBBY.get(this.env.LOBBY.idFromName('main'));
        this.ctx.waitUntil(lobby.fetch('https://lobby/complaint', { method: 'POST', body: JSON.stringify(c) }).then(() => undefined, () => undefined));
      },
      now: () => Date.now(),
      setTimer: (ms) => {
        if (this.timer) clearTimeout(this.timer);
        this.timer = ms === null ? null : setTimeout(() => core.tick(), Math.max(0, ms));
      },
      random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
    });
    return core;
  }
}

// ─── 계정 (구글 로그인 · 기록 서버 저장) [제안] ─────────────

let googleKeys: { keys: GoogleKey[]; until: number } | null = null;

/** 구글 공개 열쇠 (응답의 보관 기한만큼 기억) */
async function loadGoogleKeys(env: Env): Promise<GoogleKey[]> {
  if (env.TEST_GOOGLE_JWKS) return (JSON.parse(env.TEST_GOOGLE_JWKS) as { keys: GoogleKey[] }).keys;
  if (googleKeys && googleKeys.until > Date.now()) return googleKeys.keys;
  const res = await fetch(GOOGLE_CERTS_URL);
  const v = (await res.json()) as { keys: GoogleKey[] };
  const age = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600);
  googleKeys = { keys: v.keys, until: Date.now() + Math.min(age, 86_400) * 1000 };
  return v.keys;
}

/** POST /account/login {accessToken} (예전 판은 {idToken}) → {token, head}. 나머지는 {token, ...}로 계정 객체에 넘김 */
async function account(req: Request, url: URL, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json({ error: '없는 방법' }, 405);
  const raw = await req.text();
  if (raw.length > TRANSFER_BYTES + 10_000) return json({ error: '기록이 너무 큽니다' }, 413);
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ error: '글 모양이 틀렸습니다' }, 400);
  }
  if (url.pathname === '/account/login') {
    const clientId = env.GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID;
    const now = Math.floor(Date.now() / 1000);
    let who: { sub: string } | string;
    try {
      who = typeof v.accessToken === 'string'
        ? await verifyGoogleAccessToken(v.accessToken, clientId, now, (u, init) => fetch(u, init))
        : await verifyGoogleIdToken(String(v.idToken ?? ''), await loadGoogleKeys(env), clientId, now);
    } catch {
      return json({ error: '구글에 로그인을 확인하지 못했습니다. 잠시 뒤 다시 해 주세요' }, 502);
    }
    if (typeof who === 'string') return json({ error: who }, 401);
    const key = await accountKey(who.sub);
    const mine = env.ACCOUNT.get(env.ACCOUNT.idFromName(key));
    // 안드로이드 앱의 로그인을 브라우저가 대신 함: 접속 표 대신 앱만 바꿀 수 있는 코드를 줌
    if (v.app !== undefined) {
      if (typeof v.app !== 'string' || !/^[0-9a-f]{64}$/.test(v.app)) return json({ error: '앱에서 다시 시작해 주세요' }, 400);
      const { code } = (await (await mine.fetch('https://account/app-code', { method: 'POST', body: JSON.stringify({ challenge: v.app }) })).json()) as { code: string };
      return json({ code: `${key}.${code}` });
    }
    const res = await mine.fetch('https://account/login', { method: 'POST', body: '{}' });
    const out = (await res.json()) as { secret: string; head: unknown };
    return json({ token: `${key}.${out.secret}`, head: out.head });
  }
  if (url.pathname === '/account/claim') {
    const c = splitSession(v.code);
    if (!c || typeof v.secret !== 'string') return json({ error: '앱에서 다시 로그인해 주세요' }, 400);
    const res = await env.ACCOUNT.get(env.ACCOUNT.idFromName(c.key)).fetch('https://account/claim', { method: 'POST', body: JSON.stringify({ code: c.secret, secret: v.secret }) });
    const out = (await res.json()) as { secret: string; head: unknown } | null;
    return out ? json({ token: `${c.key}.${out.secret}`, head: out.head }) : json({ error: '시간이 지났어요. 앱에서 다시 로그인해 주세요' }, 401);
  }
  const s = splitSession(v.token);
  if (!s) return json({ error: '다시 로그인해 주세요', relogin: true }, 401);
  const op = url.pathname.slice('/account/'.length);
  if (!['load', 'save', 'logout', 'delete'].includes(op)) return json({ error: '없는 주소' }, 404);
  return env.ACCOUNT.get(env.ACCOUNT.idFromName(s.key)).fetch(`https://account/${op}`, { method: 'POST', body: JSON.stringify({ ...v, secret: s.secret, token: undefined }) });
}

export class Account extends DurableObject<Env> {
  private core = new AccountCore(
    this.ctx.storage,
    () => Date.now(),
    () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[b % 62]).join(''),
  );

  async fetch(req: Request): Promise<Response> {
    const op = new URL(req.url).pathname.slice(1);
    const v = JSON.parse(await req.text()) as { secret?: string; challenge?: string; code?: string; rev?: unknown; data?: unknown; force?: unknown };
    if (op === 'login') return json(await this.core.login());
    if (op === 'app-code') return json({ code: await this.core.appCode(String(v.challenge)) });
    if (op === 'claim') return json(await this.core.claim(String(v.code), String(v.secret)));
    if (typeof v.secret !== 'string' || !(await this.core.check(v.secret))) return json({ error: '로그인이 끝났어요. 다시 로그인해 주세요', relogin: true }, 401);
    const rev = typeof v.rev === 'number' && Number.isInteger(v.rev) && v.rev >= 0 ? v.rev : 0;
    if (op === 'load') return json(await this.core.load(rev));
    if (op === 'save') {
      const r = await this.core.save(v.data, rev, v.force === true);
      return typeof r === 'string' ? json({ error: r }, 400) : json(r);
    }
    if (op === 'logout') return json(await this.core.logout(v.secret).then(() => ({ ok: true })));
    if (op === 'delete') return json(await this.core.remove().then(() => ({ ok: true })));
    return json({ error: '없는 주소' }, 404);
  }
}
