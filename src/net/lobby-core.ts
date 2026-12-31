// 온라인 대기실 (서버 쪽, 플랫폼과 무관한 순수 로직): 접속자 목록, 방 목록, 전체 채팅·귓속말, 방 만들기, 빠른 입장.
// 원작 대기실 구성 (docs/game-design.md 3절). 클라우드플레어 대기실 객체가 이 클래스를 감쌈.
import { CHAT_KEEP, CHAT_MAX, NAME_MAX, TITLE_MAX, cleanChat, cleanText, type ChatLine, type LobbyIn, type LobbyOut, type MeetView, type RoomSummary } from './protocol';
import { badgeName } from '../rules';
import { meetView, setPledge, type Pledge } from './meet';
import { TalkWatch, hushText, type Complaint } from './complaint';

export interface LobbyHooks {
  send(client: string, msg: LobbyOut): void;
  /** 방 객체를 만들고 번호·제목·비밀번호를 넣음. 실패하면 false */
  createRoom(info: { id: string; number: number; title: string; password: string }): Promise<boolean>;
  now(): number;
  /** 방 주소용 무작위 글자 */
  randomId(): string;
  /** 모임 시간 약속이 바뀜 (서버가 꺼졌다 켜져도 남게 저장) */
  saveMeets?(list: Pledge[]): void;
  /** 신고가 들어옴 (서버가 적어 둠) */
  saveComplaint?(c: Complaint): void;
}

const CHAT_GAP = 400;
const CREATE_GAP = 3_000;
/** 같은 사람이 부르기를 보내는 간격 */
const INVITE_GAP = 2_000;
/** 모임 시간을 누르는 간격 */
const MEET_GAP = 200;

interface User {
  name: string;
  lastChat: number;
  lastCreate: number;
  lastInvite?: number;
  lastMeet?: number;
  /** 대표 칭호 이름 */
  badge: string;
}

export class LobbyCore {
  readonly users = new Map<string, User>();
  readonly rooms = new Map<string, RoomSummary>();
  /** 방마다 방장이 내보낸 기기 (빠른 입장에서 뺌) */
  private readonly bans = new Map<string, Set<string>>();
  readonly chat: ChatLine[] = [];
  /** 모임 시간 약속 */
  meets: Pledge[] = [];
  private next = 1;
  private readonly talk = new TalkWatch('대기실');

  constructor(private readonly hooks: LobbyHooks) {}

  join(client: string, rawName: string, badgeId = ''): void {
    const prev = this.users.get(client);
    const name = prev?.name ?? this.uniqueName(cleanChat(rawName, NAME_MAX) || '손님');
    const badge = badgeName(badgeId);
    const changed = !prev || prev.badge !== badge;
    this.users.set(client, prev ? { ...prev, badge } : { name, lastChat: 0, lastCreate: 0, badge });
    this.talk.seen(client, name);
    this.hooks.send(client, { t: 'welcome', name, rooms: this.roomList(), users: this.userList(), chat: this.chat, badges: this.badges(), meets: this.meetsFor(client) });
    if (changed) this.broadcast({ t: 'users', users: this.userList(), badges: this.badges() });
  }

  leave(client: string): void {
    if (!this.users.delete(client)) return;
    this.broadcast({ t: 'users', users: this.userList(), badges: this.badges() });
  }

  async message(client: string, msg: LobbyIn): Promise<void> {
    const u = this.users.get(client);
    if (!u) return;
    const now = this.hooks.now();
    switch (msg.t) {
      case 'chat': {
        const text = cleanChat(msg.text, CHAT_MAX);
        if (!text || now - u.lastChat < CHAT_GAP) return;
        u.lastChat = now;
        const hush = this.talk.hushed(client, now);
        if (hush) return this.hooks.send(client, { t: 'error', text: hushText(hush) });
        this.talk.heard(client, u.name, text, now);
        const to = cleanChat(msg.to, NAME_MAX);
        if (to) {
          const target = [...this.users.entries()].find(([, x]) => x.name === to);
          if (!target) return this.hooks.send(client, { t: 'error', text: `${to} 님은 대기실에 없습니다` });
          const line: ChatLine = { from: u.name, to, text, at: now };
          this.hooks.send(target[0], { t: 'chat', line });
          if (target[0] !== client) this.hooks.send(client, { t: 'chat', line });
          return;
        }
        const line: ChatLine = { from: u.name, text, at: now };
        this.chat.push(line);
        if (this.chat.length > CHAT_KEEP) this.chat.shift();
        return this.broadcast({ t: 'chat', line });
      }
      case 'complain': {
        const c = this.talk.complain(client, msg.name, msg.reason, now);
        if (typeof c === 'string') return this.hooks.send(client, { t: 'error', text: c });
        this.hooks.saveComplaint?.(c);
        return this.hooks.send(client, { t: 'complained', name: c.target });
      }
      case 'create': {
        if (now - u.lastCreate < CREATE_GAP) return this.hooks.send(client, { t: 'error', text: '잠시 뒤에 다시 만들어 주세요' });
        u.lastCreate = now;
        const title = cleanChat(msg.title, TITLE_MAX) || `${u.name}의 방`;
        const password = cleanText(msg.password, NAME_MAX);
        return this.create(client, title, password);
      }
      case 'invite': {
        const to = cleanChat(msg.to, NAME_MAX);
        const room = typeof msg.roomId === 'string' ? this.rooms.get(msg.roomId) : undefined;
        if (!room) return this.hooks.send(client, { t: 'error', text: '방을 찾지 못했습니다' });
        const target = [...this.users.entries()].find(([, x]) => x.name === to);
        if (!target || target[0] === client) return this.hooks.send(client, { t: 'error', text: `${to} 님은 대기실에 없습니다` });
        if (now - (u.lastInvite ?? 0) < INVITE_GAP) return this.hooks.send(client, { t: 'error', text: '잠시 뒤에 다시 불러 주세요' });
        u.lastInvite = now;
        const password = room.locked ? cleanText(msg.password, NAME_MAX) : '';
        return this.hooks.send(target[0], { t: 'invite', from: u.name, roomId: room.id, number: room.number, title: room.title, ...(password ? { password } : {}) });
      }
      case 'meet': {
        if (now - (u.lastMeet ?? 0) < MEET_GAP) return;
        u.lastMeet = now;
        const next = setPledge(this.meets, { client, name: u.name }, msg.at, msg.on === true, now);
        if (typeof next === 'string') return this.hooks.send(client, { t: 'error', text: next });
        this.meets = next;
        this.hooks.saveMeets?.(next);
        for (const id of this.users.keys()) this.hooks.send(id, { t: 'meets', meets: this.meetsFor(id) });
        return;
      }
      case 'quick': {
        const open = this.roomList().filter((r) => r.status === 'waiting' && !r.locked && r.players < r.max && !this.bans.get(r.id)?.has(client) && r.names?.length !== 0); // 모두 끊겨 기다리는 방은 빼고
        // 친구가 있는 방 먼저 [제안], 그다음 사람이 많은 방
        const friends = new Set(Array.isArray(msg.friends) ? msg.friends.filter((f): f is string => typeof f === 'string').slice(0, 50) : []);
        const hasFriend = (r: RoomSummary) => (r.names ?? []).some((n) => friends.has(n));
        open.sort((a, b) => Number(hasFriend(b)) - Number(hasFriend(a)) || b.players - a.players || a.number - b.number);
        if (open[0]) return this.hooks.send(client, { t: 'go', roomId: open[0].id });
        // 들어갈 방이 없으면 새로 만듦
        return this.create(client, `${u.name}의 방`, '');
      }
    }
  }

  meetsFor(client: string): MeetView[] {
    return meetView(this.meets, client, this.hooks.now());
  }

  private async create(client: string, title: string, password: string): Promise<void> {
    const id = this.hooks.randomId();
    const number = this.next;
    this.next = this.next >= 999 ? 1 : this.next + 1;
    const ok = await this.hooks.createRoom({ id, number, title, password });
    if (!ok) return this.hooks.send(client, { t: 'error', text: '방을 만들지 못했습니다' });
    this.hooks.send(client, { t: 'go', roomId: id, ...(password ? { password } : {}) });
  }

  /** 방 객체가 알려 온 방 상태 (gone = 닫힘) */
  report(id: string, summary: RoomSummary | null, banned: string[] = []): void {
    if (banned.length) this.bans.set(id, new Set(banned));
    else this.bans.delete(id);
    if (summary) this.rooms.set(id, summary);
    else if (!this.rooms.delete(id)) return;
    this.broadcast({ t: 'rooms', rooms: this.roomList() });
  }

  roomList(): RoomSummary[] {
    return [...this.rooms.values()].sort((a, b) => a.number - b.number);
  }

  userList(): string[] {
    return [...this.users.values()].map((u) => u.name).sort((a, b) => a.localeCompare(b, 'ko'));
  }

  /** 이름 → 대표 칭호 (단 사람만) */
  badges(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const u of this.users.values()) if (u.badge) out[u.name] = u.badge;
    return out;
  }

  private uniqueName(name: string): string {
    const taken = new Set([...this.users.values()].map((u) => u.name));
    if (!taken.has(name)) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name}${i}`)) return `${name}${i}`;
  }

  private broadcast(msg: LobbyOut): void {
    for (const id of this.users.keys()) this.hooks.send(id, msg);
  }
}
