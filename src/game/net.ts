// 온라인 대전 연결 (브라우저 쪽). 장면이 바뀌어도 연결과 받은 내용이 남도록 장면 밖에 둠.
import { checkTransfer, type TransferData } from '../net/transfer';
import { STORY_MAPS, applyAction, createGame, currentBadge, currentPlayer, nameCardCode, nameCardOf, parseSave, type Action, type GameState, type ReplayRecord, type UnitConfig } from '../rules';
import { readFormationCode } from '../net/formation-code';
import { notify } from './notify';
import { newcomers } from './waitGame';
import type { BoardView } from '../net/daily-board';
import { cleanMapId } from '../net/map-link';
import { inviteUrl, parseDuel, parseInvite, parseWatch, watchUrl, withoutInvite, type Invite } from '../net/invite';
import type { Busy, ChatLine, GameStart, LobbyIn, LobbyOut, MeetView, RoomIn, RoomOut, RoomSummary, RoomView } from '../net/protocol';

const CLIENT_KEY = 'dbr-client';
/** 편성 창(혼자 하기 대기방의 편성 화면)에서 온라인 대기방으로 돌아올 때 넘기는 편성 (registry 열쇠) */
export const ONLINE_UNITS_KEY = 'online-units';
const SERVER_KEY = 'dbr-server';
const REJOIN_KEY = 'dbr-online-game';
/** 하던 온라인 판으로 돌아갈 수 있는 시간 (그 뒤로는 판이 끝났을 것으로 봄) */
const REJOIN_MS = 3 * 60 * 60 * 1000;

/** 하던 온라인 판 (창을 닫거나 새로 고침해도 처음 화면에서 돌아가기) [제안] */
export interface Rejoin {
  roomId: string;
  name: string;
  at: number;
}

export function loadRejoin(): Rejoin | null {
  try {
    const v = JSON.parse(localStorage.getItem(REJOIN_KEY) ?? 'null') as Rejoin | null;
    if (!v || typeof v.roomId !== 'string' || !/^[a-z0-9]{1,40}$/i.test(v.roomId) || typeof v.at !== 'number') return null;
    if (Date.now() - v.at > REJOIN_MS) return null;
    return { roomId: v.roomId, name: typeof v.name === 'string' ? v.name : '', at: v.at };
  } catch {
    return null;
  }
}

export function storeRejoin(v: Rejoin | null): void {
  try {
    if (v) localStorage.setItem(REJOIN_KEY, JSON.stringify(v));
    else localStorage.removeItem(REJOIN_KEY);
  } catch {
    /* 막힌 브라우저 */
  }
}
/** 주소창에 온 방 초대 (?room=…). 한 번 읽으면 주소창에서 지워 새로 고침해도 다시 들어가지 않음 */
let invite: Invite | null | undefined;
let watch: { id: string; duel: number | null } | null = null;
let team: string | null = null;
let map: string | null = null;
function readLink(): void {
  if (invite !== undefined) return;
  invite = parseInvite(location.search);
  const id = parseWatch(location.search);
  watch = id ? { id, duel: parseDuel(location.search) } : null;
  team = new URLSearchParams(location.search).get('team');
  map = new URLSearchParams(location.search).get('map');
  if (invite || watch || team !== null || map !== null) history.replaceState(null, '', `${location.pathname}${withoutInvite(location.search)}${location.hash}`);
}
export function takeInvite(): Invite | null {
  readLink();
  const v = invite ?? null;
  invite = null;
  return v;
}

/** 초대·공유 주소로 들어왔고 아직 그 일을 하지 않았는지 (첫 실행 안내를 줄이려고 봄) */
export function cameByLink(): boolean {
  readLink();
  return !!invite || !!watch || team !== null || map !== null;
}

/** 주소창에 온 판 다시보기 번호 (?watch=…)와, 도전장이면 겨룰 자리(&duel=…). 한 번 읽으면 지움 */
export function takeWatch(): { id: string; duel: number | null } | null {
  readLink();
  const v = watch;
  watch = null;
  return v;
}

/** 주소창에 온 편성 (?team=…) [제안]. 한 번 읽으면 지움. 코드가 틀렸으면 'bad' */
export function takeTeam(): UnitConfig[] | 'bad' | null {
  readLink();
  const v = team;
  team = null;
  return v === null ? null : (readFormationCode(v) ?? 'bad');
}

/** 주소창에 온 내 맵 (?map=…) [제안 2026-12-30]. 한 번 읽으면 지움. 틀렸으면 'bad' */
export function takeMap(): string | null {
  readLink();
  const v = map;
  map = null;
  return v === null ? null : (cleanMapId(v) ?? 'bad');
}

/** 판 기록을 서버에 맡기고 다시보기 주소를 받음 [제안]. 안 되면 까닭 글 */
export async function shareReplay(record: ReplayRecord): Promise<string> {
  const v = await dailyFetch<{ id: string }>('/replay', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ record }) });
  if (typeof v === 'string') throw new Error(v);
  return watchUrl(location.href, v.id);
}

/** 이 기기의 기록을 서버에 맡기고 옮기기 코드를 받음 [제안]. 안 되면 까닭 글을 던짐 */
export async function sendTransfer(data: TransferData): Promise<string> {
  const v = await dailyFetch<{ code: string }>('/move', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ data }) });
  if (typeof v === 'string') throw new Error(v);
  return v.code;
}

/** 옮기기 코드로 기록 받기 (24시간 동안 몇 번이든). 안 되면 까닭 글 */
export async function takeTransfer(code: string): Promise<TransferData | string> {
  const v = await dailyFetch<{ data: unknown }>(`/move?${query({ code })}`);
  return typeof v === 'string' ? v : checkTransfer(v.data);
}

/** 카드 선물 맡기기 [개선]: 코드를 받음. 안 되면 까닭 글 */
export async function sendGift(card: string, from: string): Promise<{ code: string } | string> {
  return dailyFetch<{ code: string }>('/gift', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ card, from }) });
}

/** 선물 코드로 카드 받기 (한 번만). 안 되면 까닭 글 */
export async function takeGift(code: string, peek = false): Promise<{ card: string; from: string } | string> {
  return dailyFetch<{ card: string; from: string }>('/gift', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(peek ? { peek: code } : { take: code }) });
}

/** 맡겨 둔 판 기록 받기 */
export async function getSharedReplay(id: string): Promise<ReplayRecord | string> {
  const v = await dailyFetch<{ record: ReplayRecord }>(`/replay?${query({ id })}`);
  return typeof v === 'string' ? v : v.record;
}

/** 이 방의 초대 주소 (지금 게임 주소 기준) */
export function roomInviteUrl(room: RoomSession): string {
  return inviteUrl(location.href, { roomId: room.roomId, password: room.password });
}

/** 오늘의 도전 순위표 받기 [제안]. 서버가 없거나 안 닿으면 까닭 글 */
export async function getDailyBoard(day: string): Promise<BoardView | string> {
  return dailyFetch(`/daily?${query({ day, client: clientId() })}`, { signal: within(12_000) });
}

/** 오늘의 도전 판 기록 올리기: 서버가 처음부터 다시 돌려 확인한 뒤 순위표에 올림 */
export async function postDaily(day: string, name: string, actions: readonly Action[]): Promise<(BoardView & { got: { rank: number; turns: number } }) | string> {
  // 글 모양(text/plain)으로 보내 브라우저의 사전 확인 요청을 피함
  return dailyFetch('/daily', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ day, client: clientId(), name, actions }), signal: within(30_000) });
}

/** 모임 시간 받기 [제안 2026-12-30] */
export async function getMeets(): Promise<{ meets: MeetView[] } | string> {
  return dailyFetch(`/meets?${query({ client: clientId() })}`, { signal: within(8_000) });
}

/** 순위표 n번째 기록의 판 기록 (다시보기용) */
export async function getDailyReplay(day: string, place: number): Promise<{ name: string; rank: number; turns: number; actions: Action[] } | string> {
  return dailyFetch(`/daily/replay?${query({ day, place: String(place) })}`, { signal: within(12_000) });
}

/** 서버가 답하지 않았을 때의 글 (서버가 받아 보고 돌려준 까닭과 가리려고 한 곳에) */
export const UNREACHED = '서버에 닿지 않습니다';

/** 오래 답이 없으면 그만둠 (모르는 브라우저는 끝없이 기다림) */
function within(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(ms) : undefined;
}

/** 온라인에 붙지 못하는 까닭 [제안 2026-12-30]: 내 인터넷 / 게임 서버 / 서버는 열렸는데 대기실 연결만 막힘 */
export type LinkTrouble = 'offline' | 'server' | 'socket';

export async function findTrouble(): Promise<LinkTrouble> {
  if (navigator.onLine === false) return 'offline';
  const ask = (url: string, init: RequestInit) => fetch(url, { cache: 'no-store', signal: within(8000), ...init }).catch(() => null);
  // 게임을 받은 곳에 닿으면(답이 무엇이든) 내 인터넷은 되는 것. HEAD는 서비스 워커의 저장본을 거치지 않음
  const [server, home] = await Promise.all([ask(`${serverUrl().replace(/\/$/, '')}/health`, {}), ask('./', { method: 'HEAD' })]);
  if (server?.ok) return 'socket';
  return home ? 'server' : 'offline';
}

async function dailyFetch<T>(path: string, init?: RequestInit): Promise<T | string> {
  const base = serverUrl();
  if (!base) return '온라인 서버가 없습니다';
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}${path}`, init);
    const v = (await res.json()) as T & { error?: string };
    if (!res.ok || v.error) return v.error ?? '서버에서 받지 못했습니다';
    return v;
  } catch {
    return UNREACHED;
  }
}

/** 공개 온라인 서버 (클라우드플레어, 2026-12-14 첫 배포). 비밀 값이 아닌 공개 주소 */
const PUBLIC_SERVER = 'https://dice-board-rpg.steey.workers.dev';

/** 서버까지 한 번 다녀오는 시간 (밀리초). 처음 한 번은 연결을 여는 시간이라 빼고 잼. 안 이어지면 null (휴대폰 점검) */
export async function pingServer(): Promise<number | null | 'none'> {
  const base = serverUrl();
  if (!base) return 'none';
  const once = async () => {
    const t = performance.now();
    const r = await fetch(`${base.replace(/\/$/, '')}/health`, { cache: 'no-store', signal: within(5000) });
    return r.ok ? performance.now() - t : null;
  };
  try {
    return (await once()) === null ? null : await once();
  } catch {
    return null;
  }
}

/** 서버 주소: 이 기기에 적어 둔 주소 > 빌드 때 정한 주소 > 개발 서버면 이 컴퓨터, 아니면 공개 서버 */
export function serverUrl(): string {
  try {
    const own = localStorage.getItem(SERVER_KEY);
    if (own) return own;
  } catch {
    /* 막힌 브라우저 */
  }
  const built = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? '';
  if (built) return built;
  return import.meta.env.DEV ? `http://${location.hostname}:8787` : PUBLIC_SERVER;
}

/** 내 대표 칭호 id (달았고 지금도 조건을 채운 것만) [제안] */
function myBadge(): string {
  try {
    const save = parseSave(localStorage.getItem('dbr-chronicle'));
    return currentBadge(save, STORY_MAPS.map((m) => m.id)) ? (save.badge ?? '') : '';
  } catch {
    return '';
  }
}

/** 온라인 방에 보여 줄 내 명함 (숨겼으면 빈 글) [제안 2026-12-30] */
function myCard(): string {
  try {
    const save = parseSave(localStorage.getItem('dbr-chronicle'));
    return save.cardHidden ? '' : nameCardCode(nameCardOf(save, STORY_MAPS.map((m) => m.id)));
  } catch {
    return '';
  }
}

/** 이 기기 번호 (다시 들어올 때 같은 자리로). 계정이 아니라 기기마다 무작위 */
export function clientId(): string {
  try {
    let id = localStorage.getItem(CLIENT_KEY);
    if (!id || !/^[A-Za-z0-9_-]{8,40}$/.test(id)) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
      localStorage.setItem(CLIENT_KEY, id);
    }
    return id;
  } catch {
    return 'guest' + Math.floor(Math.random() * 1e9);
  }
}

export type LinkStatus = 'connecting' | 'open' | 'retrying' | 'closed';

/** 열려 있는 연결들: 인터넷이 이어지거나 다른 앱에서 돌아오면 기다리지 않고 바로 다시 붙음 [제안 2026-12-30] */
const links = new Set<{ wake: () => void }>();
if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof window.addEventListener === 'function') {
  const wakeAll = () => [...links].forEach((l) => l.wake());
  window.addEventListener('online', wakeAll);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wakeAll());
}

/** 몇 번 안 되면 그만두나 (한 번 들어갔던 방은 그만두지 않고 느리게 계속) */
const TRIES = 6;

/** 웹소켓 하나: 끊기면 몇 번 다시 붙음 */
class Link<In, Out extends { t: string }> {
  status: LinkStatus = 'connecting';
  private ws: WebSocket | null = null;
  private tries = 0;
  private closedByMe = false;
  private ping: ReturnType<typeof setInterval> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private opened = false;
  /** 서버가 일부러 닫음 (새 연결·거절·없는 방) */
  refused = false;

  constructor(
    private readonly url: string,
    private readonly onMessage: (m: Out) => void,
    private readonly onStatus: (s: LinkStatus, why?: string) => void,
    /** 한 번 붙었던 연결이면 끝까지 다시 붙음 (판이 진행 중인 방) */
    private readonly patient = false,
  ) {
    links.add(this);
    this.open();
  }

  private open(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      this.opened = true;
      this.set('open');
      // 오래 조용하면 끊는 중간 장비가 있어 가끔 신호를 보냄
      this.ping = setInterval(() => this.send({ t: 'ping' } as unknown as In), 25_000);
    };
    ws.onmessage = (ev) => {
      try {
        this.onMessage(JSON.parse(String(ev.data)) as Out);
      } catch {
        /* 모르는 글 */
      }
    };
    ws.onclose = (ev) => {
      if (this.ping) clearInterval(this.ping);
      this.ping = null;
      if (this.ws !== ws) return;
      // 4000번대: 서버가 일부러 닫음 (새 연결·거절·없는 방) → 다시 붙지 않음
      if (ev.code >= 4000) this.refused = true;
      if (this.refused || this.closedByMe) links.delete(this);
      if (this.closedByMe || this.refused || (this.tries >= TRIES && !(this.patient && this.opened))) return this.set('closed', ev.reason);
      this.tries += 1;
      this.set('retrying');
      this.timer = setTimeout(() => !this.closedByMe && this.open(), Math.min(this.tries > TRIES ? 15_000 : 8000, 500 * 2 ** this.tries));
    };
  }

  /** 끊겨서 기다리는 중이거나 그만뒀으면 지금 바로 다시 붙음 */
  wake(): void {
    if (this.closedByMe || this.refused || this.ws?.readyState !== WebSocket.CLOSED) return;
    if (this.timer) clearTimeout(this.timer);
    this.tries = 0;
    this.set('retrying');
    this.open();
  }

  private set(s: LinkStatus, why?: string): void {
    this.status = s;
    this.onStatus(s, why);
  }

  send(m: In): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  close(): void {
    this.closedByMe = true;
    links.delete(this);
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close(1000);
    this.set('closed');
  }
}

type Listener = () => void;

function query(params: Record<string, string>): string {
  return Object.entries(params)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
}

function wsBase(): string {
  return serverUrl().replace(/^http/, 'ws').replace(/\/$/, '');
}

// ─── 대기실 ─────────────────────────────────────────────

export class LobbySession {
  name = '';
  rooms: RoomSummary[] = [];
  users: string[] = [];
  /** 이름 → 대표 칭호 */
  badges: Record<string, string> = {};
  chat: ChatLine[] = [];
  status: LinkStatus = 'connecting';
  /** 서버가 일부러 닫은 까닭 (끊긴 것이면 빈 글) */
  refused = '';
  error = '';
  /** 들어갈 방 (만들기·빠른 입장의 답) */
  go: { roomId: string; password?: string } | null = null;
  /** 누가 나를 방으로 불렀나 [제안] (대기실 화면에서 물음) */
  invite: Extract<LobbyOut, { t: 'invite' }> | null = null;
  /** 모임 시간 (예전 서버면 null) [제안 2026-12-30] */
  meets: MeetView[] | null = null;
  private link: Link<LobbyIn, LobbyOut>;
  private listeners = new Set<Listener>();

  constructor(name: string) {
    this.link = new Link(
      `${wsBase()}/lobby?${query({ client: clientId(), name, badge: myBadge() })}`,
      (m) => this.receive(m),
      (s, why) => {
        this.status = s;
        // 끊긴 동안 옛 목록을 보여 주지 않음 (다시 붙으면 서버가 새로 보냄)
        if (s !== 'open') Object.assign(this, { rooms: [], users: [] });
        this.refused = s === 'closed' && this.link.refused ? why || '서버가 연결을 닫았어요' : '';
        this.emit();
      },
    );
  }

  private receive(m: LobbyOut): void {
    switch (m.t) {
      case 'welcome':
        Object.assign(this, { name: m.name, rooms: m.rooms, users: m.users, chat: [...m.chat], badges: m.badges ?? {}, meets: m.meets ?? null });
        break;
      case 'meets':
        this.meets = m.meets;
        break;
      case 'rooms':
        this.rooms = m.rooms;
        break;
      case 'users':
        this.users = m.users;
        this.badges = m.badges ?? {};
        break;
      case 'chat':
        this.chat.push(m.line);
        if (this.chat.length > 80) this.chat.shift();
        break;
      case 'go':
        this.go = { roomId: m.roomId, ...(m.password ? { password: m.password } : {}) };
        break;
      case 'invite':
        this.invite = m;
        break;
      case 'complained':
        this.error = `${m.name} 님을 신고했어요. 운영자가 살펴볼게요`;
        break;
      case 'error':
        this.error = m.text;
        break;
    }
    this.emit();
  }

  send(m: LobbyIn): void {
    this.link.send(m);
  }

  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of [...this.listeners]) fn();
  }

  close(): void {
    this.listeners.clear();
    this.link.close();
  }
}

// ─── 방 ────────────────────────────────────────────────

export class RoomSession {
  view: RoomView | null = null;
  chat: ChatLine[] = [];
  status: LinkStatus = 'connecting';
  error = '';
  denied = '';
  /** 진행 중이거나 막 끝난 판 */
  game: GameStart | null = null;
  /** 판의 행동 (서버가 보낸 차례대로) */
  actions: Action[] = [];
  /** 이 행동 번호가 자동 진행(시간 초과·끊김)이었나 */
  auto = new Set<number>();
  clock: { at: number; seconds: number; got: number } | null = null;
  ended = false;
  /** 판 진행을 따라가는 상태 (화면이 멈춘 동안에도 내 차례를 알려고) */
  private follow: GameState | null = null;
  /** 마지막으로 알린 내 차례 (턴 번호:순번) */
  private told = '';
  /** 새 판이 시작됨 (장면이 판 화면으로 넘어갈 때 지움) */
  started = false;
  private link: Link<RoomIn, RoomOut>;
  private listeners = new Set<Listener>();

  constructor(
    readonly roomId: string,
    readonly name: string,
    readonly password = '',
  ) {
    this.link = new Link(
      `${wsBase()}/room/${roomId}?${query({ client: clientId(), name, pw: password, badge: myBadge(), card: myCard() })}`,
      (m) => this.receive(m),
      (s, why) => {
        if (s === 'open') this.chat = []; // 다시 붙으면 서버가 채팅을 처음부터 다시 보냄
        this.status = s;
        if (s === 'open' && this.busy) this.send({ t: 'busy', what: this.busy });
        if (s === 'closed' && why && !this.denied) this.denied = why;
        this.emit();
      },
      true,
    );
  }

  private receive(m: RoomOut): void {
    switch (m.t) {
      case 'room': {
        // 다른 앱을 보고 있을 때 누가 들어오면 알림 [제안 2026-12-30]
        const came = newcomers(this.view, m.room);
        if (came.length) notify.show(`${came[0]} 님이 방에 들어왔어요`, 'dbr-join');
        this.view = m.room;
        // 판이 이미 끝난 방이면 돌아갈 판이 없음
        if (m.room.phase === 'waiting' && loadRejoin()?.roomId === this.roomId) storeRejoin(null);
        break;
      }
      case 'chat':
        this.chat.push(m.line);
        if (this.chat.length > 80) this.chat.shift();
        break;
      case 'complained':
        this.error = `${m.name} 님을 신고했어요. 운영자가 살펴볼게요`;
        break;
      case 'error':
        this.error = m.text;
        break;
      case 'denied':
        this.denied = m.text;
        if (loadRejoin()?.roomId === this.roomId) storeRejoin(null);
        break;
      case 'game': {
        // 같은 판에 다시 붙었으면 행동 목록만 바꿈 (앞부분은 같음)
        const same = this.game && this.game.seed === m.game.seed && !this.ended;
        this.game = m.game;
        this.actions = [...m.game.actions];
        // 내 자리가 있는 판이면 기억 (창을 닫아도 처음 화면에서 돌아오게)
        if (m.game.you !== null) storeRejoin({ roomId: this.roomId, name: this.name, at: Date.now() });
        if (!same) {
          this.auto.clear();
          this.ended = false;
          this.clock = null;
          this.started = true;
          this.told = '';
          if (m.game.you !== null && m.game.actions.length === 0) notify.show('판이 시작됐어요!', 'dbr-start');
        }
        this.followGame();
        break;
      }
      case 'action':
        if (m.at === this.actions.length) {
          this.actions.push(m.action);
          this.followStep(m.action);
        }
        if (m.auto) this.auto.add(m.at);
        break;
      case 'clock':
        this.clock = { at: m.at, seconds: m.seconds, got: Date.now() };
        break;
      case 'ended':
        this.ended = true;
        storeRejoin(null);
        break;
    }
    this.emit();
  }

  /** 받은 판을 처음부터 따라 돌림 */
  private followGame(): void {
    try {
      let st = createGame(this.game!.config).state;
      for (const a of this.actions) st = applyAction(st, a).state;
      this.follow = st;
    } catch {
      this.follow = null;
    }
    this.checkMyTurn();
  }

  private followStep(a: Action): void {
    if (!this.follow) return;
    try {
      this.follow = applyAction(this.follow, a).state;
    } catch {
      this.follow = null;
    }
    this.checkMyTurn();
  }

  /** 내 차례가 새로 오면 알림 (다른 앱을 보고 있을 때만 실제로 뜸) [제안] */
  private checkMyTurn(): void {
    const st = this.follow;
    const you = this.game?.you;
    if (!st || you === null || you === undefined || st.pending.kind !== 'turn' || currentPlayer(st) !== you) return;
    const key = `${st.turn.number}:${st.turn.index}`;
    if (key === this.told) return;
    this.told = key;
    notify.show(`${st.turn.number}턴, 내 차례예요!`, 'dbr-turn');
  }

  /** 내 자리 */
  mySeat(): number {
    return this.view?.seats.findIndex((s) => s.you) ?? -1;
  }

  amHost(): boolean {
    return !!this.view?.seats.some((s) => s.you && s.host);
  }

  send(m: RoomIn): void {
    this.link.send(m);
  }

  /** 방을 열어 둔 채 다른 화면에 있는지 알림 (방 자리에 「봇과 두는 중」) [제안 2026-12-30] */
  private busy: Busy | null = null;

  setBusy(what: Busy | null): void {
    if (this.busy === what) return;
    this.busy = what;
    this.send({ t: 'busy', what });
  }

  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of [...this.listeners]) fn();
  }

  close(): void {
    this.listeners.clear();
    this.link.close();
  }
}

/** 지금 연결 (장면 사이에 하나씩만) */
export const online: { lobby: LobbySession | null; room: RoomSession | null } = { lobby: null, room: null };
