// 온라인 대기방 + 판 진행 (서버 쪽, 플랫폼과 무관한 순수 로직). 클라우드플레어 방 객체가 이 클래스를 감쌈.
// 판은 서버가 규칙 엔진으로 직접 돌림: 사람은 행동을 보내고, 서버가 검사해 모두에게 같은 행동을 돌려줌.
import { TalkWatch, hushText, type Complaint } from './complaint';
import {
  DEFAULT_ROOM,
  MAPS,
  MODE_NAMES,
  MODE_SIZE,
  MAX_PLAYERS,
  Rng,
  SEAT_NAMES,
  addSeriesGame,
  applyAction,
  gameResult,
  newSeries,
  seriesDone,
  seriesStandings,
  autoFormation,
  botActionFor,
  createGame,
  formationProblems,
  mapById,
  MY_MAP_NAME_MAX,
  myMapId,
  readMyMap,
  parseLobbyState,
  parseUnits,
  roomConfig,
  roomProblems,
  roomRule,
  timeoutAction,
  type Action,
  type GameConfig,
  type GameState,
  type RoomSettings,
  type Seat,
  type Series,
  badgeName,
  readNameCard,
} from '../rules';
import { CHAT_KEEP, CHAT_MAX, NAME_MAX, cleanChat, type Busy, type ChatLine, type RoomIn, type RoomOut, type RoomSummary, type RoomView } from './protocol';

export interface RoomHooks {
  send(client: string, msg: RoomOut): void;
  /** 대기실 방 목록에 알림 (null = 방이 닫힘). banned = 방장이 내보낸 기기 (빠른 입장이 이 방을 고르지 않게) */
  report(summary: RoomSummary | null, banned?: string[]): void;
  now(): number;
  /** 타이머 하나: ms 뒤 tick() 부름. null = 끔 */
  setTimer(ms: number | null): void;
  /** 0 이상 1 미만 */
  random(): number;
  /** 신고가 들어옴 (서버가 적어 둠) */
  saveComplaint?(c: Complaint): void;
}

/** 봇 행동 사이 쉬는 시간 (ms) */
export const BOT_DELAY = 700;
/** 사람들이 연출을 다 보기를 기다리는 최대 시간 (ms) */
export const SYNC_WAIT = 30_000;
/** 차례 시계에 더 주는 여유 (통신 지연, ms) */
export const CLOCK_GRACE = 2_000;
/** 연결이 끊긴 사람을 기다리는 시간 (ms). 지나면 자동 진행 */
export const DROP_GRACE = 10_000;
/**
 * 마지막 사람까지 끊긴 방을 그대로 멈춰 두고 기다리는 시간 (ms) [제안 2026-12-30]. 돌아오면 이어서 하고, 지나면 닫음.
 * 연결이 하나도 없는 방 객체는 서버가 1~2분 뒤 내려서 더 길게 잡지 않음
 */
export const EMPTY_GRACE = 60_000;
/** 채팅 간격 (ms) */
const CHAT_GAP = 400;

interface SeatState extends Seat {
  client: string | null;
  ready: boolean;
}

interface Member {
  client: string;
  name: string;
  seat: number | null;
  connected: boolean;
  /** 이 사람 화면이 연출을 마친 행동 번호 */
  synced: number;
  leftAt: number;
  lastChat: number;
  /** 대표 칭호 이름 */
  badge: string;
  /** 소환사 명함 글 (바르지 않으면 빈 글) */
  card: string;
  /** 방을 열어 둔 채 다른 화면에 있음 */
  busy?: Busy;
}

interface Game {
  seed: number;
  config: GameConfig;
  humans: number[];
  /** 플레이어 번호 → 자리 번호 */
  seatOfPlayer: number[];
  state: GameState;
  actions: Action[];
  lastAt: number;
  /** 시계를 건 행동 번호 */
  clockAt: number | null;
  deadline: number | null;
  /** 연전이면 이 판 전까지의 결과 */
  series?: Series;
}

export class RoomCore {
  readonly seats: SeatState[];
  settings: RoomSettings = { ...DEFAULT_ROOM };
  readonly members = new Map<string, Member>();
  host: string | null = null;
  readonly chat: ChatLine[] = [];
  game: Game | null = null;
  /** 연전 [제안]: 같은 자리 구성이면 판마다 결과를 더함. key는 자리 구성, names는 판 안 플레이어 이름 */
  series: (Series & { key: string; names: string[] }) | null = null;
  /** 방장이 내보낸 기기 (다시 못 들어옴) */
  private readonly banned = new Set<string>();
  private rng: Rng;
  /** 아무도 없어 멈춰 둔 방: 이 시각까지 기다림 */
  private holdUntil: number | null = null;
  private readonly talk: TalkWatch;

  constructor(
    readonly id: string,
    readonly number: number,
    readonly title: string,
    private readonly password: string,
    private readonly hooks: RoomHooks,
  ) {
    this.seats = SEAT_NAMES.map((name, i) => ({ kind: 'empty', name, units: [], side: i % 2, client: null, ready: false }));
    this.rng = new Rng(Math.floor(hooks.random() * 1_000_000_000));
    this.talk = new TalkWatch(`${number}번 방`);
  }

  get phase(): 'waiting' | 'playing' {
    return this.game ? 'playing' : 'waiting';
  }

  /** 팀전이면 그 인원, 개인전이면 6 */
  private seatLimit(): number {
    return this.settings.mode === 'solo' ? MAX_PLAYERS : MODE_SIZE[this.settings.mode];
  }

  // ─── 들어오고 나감 ─────────────────────────────────

  join(client: string, rawName: string, password: string, badgeId = '', cardCode = ''): void {
    const card = readNameCard(cardCode) ? cardCode : '';
    const old = this.members.get(client);
    if (old) {
      old.badge = badgeName(badgeId);
      old.card = card;
      old.connected = true;
      this.resume();
      if (old.seat === null && !this.game) this.takeSeat(old);
      this.welcome(old);
      this.system(`${old.name} 님이 다시 들어왔습니다`);
      this.changed();
      this.pump();
      return;
    }
    if (this.banned.has(client)) return this.hooks.send(client, { t: 'denied', text: '방장이 내보낸 방이라 들어갈 수 없습니다' });
    if (this.password && password !== this.password) return this.hooks.send(client, { t: 'denied', text: '비밀번호가 맞지 않습니다' });
    if (this.game && this.settings.noWatch) return this.hooks.send(client, { t: 'denied', text: '관전을 막은 방이라 판이 끝난 뒤에 들어갈 수 있습니다' });
    const name = this.uniqueName(cleanChat(rawName, NAME_MAX) || '손님');
    const m: Member = { client, name, seat: null, connected: true, synced: -1, leftAt: 0, lastChat: 0, badge: badgeName(badgeId), card };
    if (!this.game) {
      if (this.freeSeat() === null) return this.hooks.send(client, { t: 'denied', text: '자리가 다 찼습니다' });
      this.takeSeat(m);
    }
    this.members.set(client, m);
    this.talk.seen(client, name);
    if (!this.host && m.seat !== null) this.host = client;
    this.welcome(m);
    this.system(m.seat === null ? `${name} 님이 구경하러 왔습니다` : `${name} 님이 들어왔습니다`);
    // 방장이 봇과 두며 기다리던 중이면 들어온 사람이 멀뚱히 있지 않게
    const boss = this.host && this.host !== client ? this.members.get(this.host) : undefined;
    if (boss?.busy === 'game' && boss.connected && m.seat !== null) this.system(`${boss.name} 님은 봇과 두며 기다리는 중이에요. 들어온 것을 알렸어요`);
    this.changed();
  }

  /** meant: 스스로 나감 (아니면 연결이 끊긴 것) */
  leave(client: string, meant = true): void {
    const m = this.members.get(client);
    if (!m) return;
    // 마지막 사람이면 방을 멈춰 두고 잠깐 기다림. 대기 중에 스스로 나간 것이면 바로 닫음
    const last = m.seat !== null && ![...this.members.values()].some((x) => x !== m && x.connected && (!this.game || x.seat !== null));
    const hold = last && (!!this.game || !meant);
    if (hold) this.holdUntil = this.hooks.now() + EMPTY_GRACE;
    if (hold || (this.game && m.seat !== null)) {
      // 판 도중: 자리는 남기고 연결만 끊김 (돌아오면 이어서, 늦으면 자동 진행)
      m.connected = false;
      m.leftAt = this.hooks.now();
      this.system(`${m.name} 님의 연결이 끊겼습니다`);
    } else {
      this.members.delete(client);
      if (m.seat !== null) this.freeUp(m.seat);
      this.system(`${m.name} 님이 나갔습니다`);
    }
    if (this.host === client && !hold) this.pickHost();
    if (this.holdUntil === null && this.closeEmpty()) return;
    this.changed();
    this.pump();
  }

  /** 아무도 없으면 방을 닫음 */
  private closeEmpty(): boolean {
    if ([...this.members.values()].some((x) => x.connected)) return false;
    this.hooks.setTimer(null);
    this.hooks.report(null);
    return true;
  }

  /** 멈춰 둔 방에 누가 돌아옴: 판이면 바로 이어 가고, 대기 중이면 모두 돌아왔을 때 기다리기를 그만둠 */
  private resume(): void {
    if (this.holdUntil === null) return;
    const away = [...this.members.values()].filter((m) => !m.connected);
    if (!this.game && away.length) return;
    const now = this.hooks.now();
    this.holdUntil = null;
    this.hooks.setTimer(null);
    if (!this.host || !this.members.get(this.host)?.connected) this.pickHost();
    // 멈춰 있던 동안은 차례 시계와 끊긴 사람 기다리기에 넣지 않음
    for (const m of away) m.leftAt = now;
    if (this.game) Object.assign(this.game, { lastAt: now, clockAt: null, deadline: null });
  }

  /** 기다려도 돌아오지 않음: 판을 그만두고, 끊긴 사람 자리를 비움 */
  private endHold(): void {
    this.holdUntil = null;
    if (this.game) this.abort();
    else {
      this.hooks.setTimer(null);
      this.dropAway();
    }
    if (this.closeEmpty()) return;
    if (!this.host || !this.members.get(this.host)) this.pickHost();
    this.changed();
  }

  /** 끊긴 사람을 내보내고 자리를 비움 */
  private dropAway(): void {
    for (const m of [...this.members.values()]) {
      if (m.connected) continue;
      this.members.delete(m.client);
      if (m.seat !== null) this.freeUp(m.seat);
    }
  }

  private uniqueName(name: string): string {
    const taken = new Set([...this.members.values()].map((m) => m.name));
    if (!taken.has(name)) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name}${i}`)) return `${name}${i}`;
  }

  private freeSeat(): number | null {
    const i = this.seats.findIndex((s, i) => s.kind === 'empty' && i < this.seatLimit());
    if (i >= 0) return i;
    // 팀전은 봇 자리를 사람에게 내줌
    const b = this.seats.findIndex((s, i) => s.kind === 'bot' && i < this.seatLimit());
    return b >= 0 ? b : null;
  }

  private takeSeat(m: Member): void {
    const i = this.freeSeat();
    if (i === null) return;
    const s = this.seats[i];
    Object.assign(s, { kind: 'human', name: m.name, client: m.client, ready: false, units: s.kind === 'bot' ? s.units : [] });
    m.seat = i;
  }

  private freeUp(i: number): void {
    const team = this.settings.mode !== 'solo';
    Object.assign(this.seats[i], {
      kind: team && i < this.seatLimit() ? 'bot' : 'empty',
      name: SEAT_NAMES[i],
      client: null,
      ready: false,
      units: team ? autoFormation(this.rng, this.settings.summonCap) : [],
    });
  }

  private pickHost(): void {
    const next = this.seats.find((s) => s.kind === 'human' && s.client && this.members.get(s.client)?.connected);
    this.host = next?.client ?? null;
  }

  // ─── 받은 글 ───────────────────────────────────────

  message(client: string, msg: RoomIn): void {
    const m = this.members.get(client);
    if (!m) return;
    const err = (text: string) => this.hooks.send(client, { t: 'error', text });
    const isHost = this.host === client;
    switch (msg.t) {
      case 'chat': {
        const text = cleanChat(msg.text, CHAT_MAX);
        const now = this.hooks.now();
        if (!text || now - m.lastChat < CHAT_GAP) return;
        m.lastChat = now;
        const hush = this.talk.hushed(client, now);
        if (hush) return err(hushText(hush));
        this.talk.heard(client, m.name, text, now);
        return this.say({ from: m.name, text, at: now });
      }
      case 'complain': {
        const c = this.talk.complain(client, msg.name, msg.reason, this.hooks.now());
        if (typeof c === 'string') return err(c);
        this.hooks.saveComplaint?.(c);
        return this.hooks.send(client, { t: 'complained', name: c.target });
      }
      case 'settings': {
        if (!isHost) return err('방장만 바꿀 수 있습니다');
        if (this.game) return err('판이 끝난 뒤에 바꿀 수 있습니다');
        const room = parseLobbyState(JSON.stringify({ room: msg.settings, seats: this.seats.map(({ kind, name, units, side }) => ({ kind, name, units, side })) }), 1)?.room;
        if (!room) return err('방 설정이 올바르지 않습니다');
        if (room.mode !== 'solo') {
          const need = MODE_SIZE[room.mode];
          if (this.seats.some((s, i) => s.kind === 'human' && i >= need)) return err(`${MODE_NAMES[room.mode]}은 앞 ${need}자리만 씁니다. 뒷자리 사람이 있어 바꿀 수 없습니다`);
        }
        // 내 맵: 이름은 대기실에도 보이므로 채팅처럼 욕설을 가림 [제안 2026-12-30]
        const own = readMyMap(room.mapId);
        if (own) room.mapId = myMapId(own.base, own.edits, cleanChat(own.name, MY_MAP_NAME_MAX));
        const modeChanged = room.mode !== this.settings.mode;
        this.series = null; // 설정이 바뀌면 연전은 처음부터
        this.settings = room;
        this.seats.forEach((s, i) => {
          if (room.mode !== 'solo') {
            const need = MODE_SIZE[room.mode];
            if (i >= need && s.kind === 'bot') this.freeUp(i);
            if (i >= need) s.kind = 'empty';
            else if (s.kind === 'empty') Object.assign(s, { kind: 'bot', units: autoFormation(this.rng, room.summonCap) });
            if (modeChanged) s.side = i % 2;
          }
          if (s.kind === 'bot' && formationProblems(s.units, room.summonCap).length) s.units = autoFormation(this.rng, room.summonCap);
          s.ready = false;
        });
        return this.changed();
      }
      case 'seat-kind': {
        if (!isHost) return err('방장만 바꿀 수 있습니다');
        const s = this.seats[msg.seat];
        if (this.game || !s || s.kind === 'human' || msg.seat >= this.seatLimit()) return;
        if (msg.kind === 'bot') Object.assign(s, { kind: 'bot', name: SEAT_NAMES[msg.seat], units: autoFormation(this.rng, this.settings.summonCap) });
        else if (this.settings.mode === 'solo') Object.assign(s, { kind: 'empty', units: [] });
        return this.changed();
      }
      case 'kick': {
        if (!isHost) return err('방장만 내보낼 수 있습니다');
        if (this.game) return err('판이 끝난 뒤에 내보낼 수 있습니다');
        const s = this.seats[msg.seat];
        if (!s || s.kind !== 'human' || !s.client || s.client === client) return;
        const target = s.client;
        const out = this.members.get(target);
        this.banned.add(target);
        this.members.delete(target);
        this.freeUp(msg.seat);
        this.hooks.send(target, { t: 'denied', text: '방장이 방에서 내보냈습니다' });
        this.system(`${out?.name ?? s.name} 님을 방장이 내보냈습니다`);
        return this.changed();
      }
      case 'host': {
        if (!isHost) return err('방장만 넘길 수 있습니다');
        const s = this.seats[msg.seat];
        const to = s?.client ? this.members.get(s.client) : undefined;
        if (!s || s.kind !== 'human' || !to || to.client === client) return;
        if (!to.connected) return err('연결이 끊긴 사람에게는 넘길 수 없습니다');
        this.host = to.client;
        s.ready = false; // 방장은 준비가 따로 없음
        this.system(`${to.name} 님이 방장이 됐습니다`);
        return this.changed();
      }
      case 'formation': {
        if (this.game || m.seat === null) return;
        const units = parseUnits(msg.units);
        if (!units) return err('편성이 올바르지 않습니다');
        Object.assign(this.seats[m.seat], { units, ready: false });
        return this.changed();
      }
      case 'side': {
        const s = this.seats[msg.seat];
        if (this.game || !s || this.settings.mode === 'solo') return;
        if (!(s.client === client || (isHost && s.kind === 'bot'))) return err('내 자리나 봇 자리만 바꿀 수 있습니다');
        s.side = 1 - s.side;
        this.seats.forEach((x) => (x.ready = false));
        return this.changed();
      }
      case 'ready': {
        if (this.game || m.seat === null) return;
        this.seats[m.seat].ready = msg.ready === true;
        return this.changed();
      }
      case 'busy': {
        const what = msg.what === 'game' || msg.what === 'replay' ? msg.what : undefined;
        if (this.game || m.seat === null || m.busy === what) return;
        m.busy = what;
        return this.changed();
      }
      case 'start':
        if (!isHost) return err('방장만 시작할 수 있습니다');
        return this.start(err);
      case 'act':
        return this.act(m, msg.at, msg.action, err);
      case 'synced':
        if (typeof msg.at === 'number' && msg.at > m.synced) m.synced = msg.at;
        return this.pump();
    }
  }

  /** 시작할 수 없는 까닭 (없으면 빈 목록) */
  startProblems(): string[] {
    const out = roomProblems(this.settings, this.seats);
    const waiting = this.seats.filter((s) => s.kind === 'human' && s.client !== this.host && !s.ready).map((s) => s.name);
    if (waiting.length) out.push(`준비를 기다리는 중: ${waiting.join(', ')}`);
    return out;
  }

  private start(err: (t: string) => void): void {
    if (this.game) return;
    const problems = this.startProblems();
    if (problems.length) return err(problems[0]);
    const seed = Math.floor(this.hooks.random() * 1_000_000_000);
    const { config, humans } = roomConfig(this.settings, this.seats, seed);
    const seatOfPlayer = this.seats.flatMap((s, i) => (s.kind === 'empty' ? [] : [i]));
    // 연전: 자리 구성이 같고 아직 안 끝났으면 이어 감, 아니면 새로
    const total = this.settings.series ?? 1;
    const key = this.seats.map((s) => (s.kind === 'empty' ? '' : `${s.kind}:${s.client ?? s.name}`)).join('|');
    if (total < 2) this.series = null;
    else if (!this.series || seriesDone(this.series) || this.series.key !== key || this.series.total !== total)
      this.series = { ...newSeries(total), key, names: config.players.map((p) => p.name) };
    const series = this.series ? { total: this.series.total, ranks: this.series.ranks.map((r) => [...r]) } : undefined;
    this.game = { series, seed, config, humans, seatOfPlayer, state: createGame(config).state, actions: [], lastAt: this.hooks.now(), clockAt: null, deadline: null };
    for (const m of this.members.values()) {
      m.synced = -1;
      m.busy = undefined;
      if (m.connected) this.sendGame(m);
    }
    this.system('판이 시작됐습니다');
    this.changed();
    this.pump();
  }

  private act(m: Member, at: number, action: Action, err: (t: string) => void): void {
    const g = this.game;
    if (!g || m.seat === null) return;
    const p = g.state.pending;
    if (p.kind === 'over') return;
    if (g.seatOfPlayer[p.player] !== m.seat) return err('내 차례가 아닙니다');
    if (at !== g.actions.length) return; // 늦게 온 글 (이미 자동 진행됨)
    if (!this.apply(action, false)) err('할 수 없는 행동입니다');
  }

  /** 행동을 규칙 엔진에 넣고 모두에게 알림. 규칙에 어긋나면 false */
  private apply(action: Action, auto: boolean): boolean {
    const g = this.game!;
    let next: GameState;
    try {
      next = applyAction(g.state, action).state;
    } catch {
      return false;
    }
    const at = g.actions.length;
    g.state = next;
    g.actions.push(action);
    g.lastAt = this.hooks.now();
    g.clockAt = null;
    g.deadline = null;
    this.broadcast({ t: 'action', at, action, ...(auto ? { auto: true } : {}) });
    this.pump();
    return true;
  }

  // ─── 판 진행 (봇·시계·끊긴 사람) ──────────────────

  /** 다음에 할 일을 정함: 지금 할 수 있으면 하고, 아니면 타이머를 맞춤 */
  tick(): void {
    this.pump();
  }

  private pump(): void {
    if (this.holdUntil !== null) {
      const left = this.holdUntil - this.hooks.now();
      return left > 0 ? this.hooks.setTimer(left) : this.endHold();
    }
    const g = this.game;
    if (!g) return;
    const p = g.state.pending;
    if (p.kind === 'over') return this.finish();
    const now = this.hooks.now();
    const at = g.actions.length;
    const seat = this.seats[g.seatOfPlayer[p.player]];
    const m = seat.client ? this.members.get(seat.client) : undefined;
    if (seat.kind === 'human' && m && !m.connected && now < m.leftAt + DROP_GRACE) return this.hooks.setTimer(m.leftAt + DROP_GRACE - now);
    if (seat.kind !== 'human' || !m || !m.connected) {
      // 봇, 또는 끊긴 사람: 모두 연출을 다 봤거나 오래 기다렸으면 둠
      const due = Math.max(g.lastAt + BOT_DELAY, this.allSynced(at) ? now : g.lastAt + SYNC_WAIT);
      if (now < due) return this.hooks.setTimer(due - now);
      const action = seat.kind === 'bot' ? botActionFor(this.settings.botLevel === 'hard' ? 'normal' : this.settings.botLevel)(g.state) : timeoutAction(g.state);
      this.apply(action, seat.kind === 'human');
      return;
    }
    // 사람 차례: 그 사람 화면이 따라오면 시계를 검
    if (g.clockAt !== at) {
      const start = m.synced >= at ? now : g.lastAt + SYNC_WAIT;
      if (now < start) return this.hooks.setTimer(start - now);
      g.clockAt = at;
      const limit = this.settings.turnTime ?? null;
      g.deadline = limit ? now + limit * 1000 + CLOCK_GRACE : null;
      if (limit) this.broadcast({ t: 'clock', at, seconds: limit });
    }
    if (g.deadline === null) return this.hooks.setTimer(null);
    if (now < g.deadline) return this.hooks.setTimer(g.deadline - now);
    this.apply(timeoutAction(g.state), true);
  }

  private allSynced(at: number): boolean {
    return [...this.members.values()].every((m) => !m.connected || m.seat === null || m.synced >= at);
  }

  private finish(): void {
    this.hooks.setTimer(null);
    if (this.series && this.game) this.series = { ...this.series, ...addSeriesGame(this.series, gameResult(this.game.state)) };
    this.game = null;
    this.broadcast({ t: 'ended' });
    this.afterGame();
    this.system('판이 끝났습니다');
    this.changed();
  }

  /** 사람이 모두 나간 판: 그만둠 */
  private abort(): void {
    this.hooks.setTimer(null);
    this.game = null;
    this.broadcast({ t: 'ended' });
    this.afterGame();
  }

  private afterGame(): void {
    this.dropAway();
    this.seats.forEach((s) => (s.ready = false));
    for (const m of this.members.values()) if (m.seat === null) this.takeSeat(m);
    if (!this.host || !this.members.get(this.host)) this.pickHost();
  }

  // ─── 보내기 ────────────────────────────────────────

  private welcome(m: Member): void {
    this.hooks.send(m.client, { t: 'room', room: this.view(m.client) });
    for (const line of this.chat) this.hooks.send(m.client, { t: 'chat', line });
    if (this.game) this.sendGame(m);
  }

  private sendGame(m: Member): void {
    const g = this.game!;
    const you = m.seat === null ? null : g.seatOfPlayer.indexOf(m.seat);
    this.hooks.send(m.client, {
      t: 'game',
      game: {
        seed: g.seed,
        config: g.config,
        humans: g.humans,
        you: you === null || you < 0 ? null : you,
        actions: [...g.actions],
        turnTime: this.settings.turnTime ?? null,
        botLevel: this.settings.botLevel ?? 'normal',
        ...(g.series ? { series: g.series } : {}),
      },
    });
  }

  view(client: string): RoomView {
    return {
      id: this.id,
      number: this.number,
      title: this.title,
      settings: this.settings,
      seats: this.seats.map((s) => ({
        kind: s.kind,
        name: s.name,
        units: s.units,
        side: s.side,
        ready: s.ready,
        connected: s.kind !== 'human' || !!(s.client && this.members.get(s.client)?.connected),
        you: s.client === client,
        host: !!s.client && s.client === this.host,
        ...(s.client && this.members.get(s.client)?.badge ? { badge: this.members.get(s.client)!.badge } : {}),
        ...(s.client && this.members.get(s.client)?.card ? { card: this.members.get(s.client)!.card } : {}),
        ...(s.client && this.members.get(s.client)?.busy ? { busy: this.members.get(s.client)!.busy } : {}),
      })),
      phase: this.phase,
      locked: !!this.password,
      spectators: [...this.members.values()].filter((m) => m.seat === null && m.connected).map((m) => m.name),
      ...(this.series
        ? { series: { total: this.series.total, played: this.series.ranks.length, table: seriesStandings(this.series, this.series.names).map(({ name, points, place }) => ({ name, points, place })) } }
        : {}),
    };
  }

  summary(): RoomSummary {
    const map = this.settings.randomMap ? null : mapById(this.settings.mapId);
    return {
      id: this.id,
      number: this.number,
      title: this.title,
      mapName: map?.name ?? `무작위 (${MAPS.length}개 중)`,
      mode: MODE_NAMES[this.settings.mode],
      players: this.seats.filter((s) => s.kind !== 'empty').length,
      max: this.seatLimit(),
      cap: this.settings.summonCap,
      rule: roomRule(this.settings).name,
      status: this.phase,
      locked: !!this.password,
      ...(this.settings.noWatch ? { noWatch: true } : {}),
      names: [...this.members.values()].filter((m) => m.connected).map((m) => m.name).slice(0, 8),
    };
  }

  private broadcast(msg: RoomOut): void {
    for (const m of this.members.values()) if (m.connected) this.hooks.send(m.client, msg);
  }

  private changed(): void {
    for (const m of this.members.values()) if (m.connected) this.hooks.send(m.client, { t: 'room', room: this.view(m.client) });
    this.hooks.report(this.summary(), [...this.banned]);
  }

  private say(line: ChatLine): void {
    this.chat.push(line);
    if (this.chat.length > CHAT_KEEP) this.chat.shift();
    this.broadcast({ t: 'chat', line });
  }

  private system(text: string): void {
    this.say({ from: '', text, system: true, at: this.hooks.now() });
  }
}
