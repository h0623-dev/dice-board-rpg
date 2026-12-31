// 온라인 대전 주고받는 글 (클라이언트·서버 공용). 화면·서버 플랫폼 코드는 넣지 않음.
import { maskProfanity } from './profanity';
import type { Action, BotLevel, GameConfig, RoomSettings, SeatKind, Series, UnitConfig } from '../rules';

export const NAME_MAX = 12;
export const TITLE_MAX = 24;
export const CHAT_MAX = 200;
export const CHAT_KEEP = 50;
/** 한 번에 받는 글 크기 (바이트) */
export const MESSAGE_MAX = 16_000;

export interface RoomSummary {
  id: string;
  /** 대기실에서 보이는 방 번호 */
  number: number;
  title: string;
  mapName: string;
  mode: string;
  players: number;
  max: number;
  cap: number | null;
  rule: string;
  status: 'waiting' | 'playing';
  locked: boolean;
  /** 관전을 막은 방 (없으면 허용) */
  noWatch?: boolean;
  /** 방에 접속해 있는 사람 이름 (친구 찾기용, 8명까지) [제안] */
  names?: string[];
}

/** 모임 시간 한 칸 [제안 2026-12-30]: at부터 한 시간 */
export interface MeetView {
  at: number;
  count: number;
  names: string[];
  /** 이 글을 받는 사람도 약속함 */
  mine?: boolean;
}

export interface ChatLine {
  from: string;
  text: string;
  /** 귓속말이면 받는 사람 */
  to?: string;
  /** 알림 (입장·퇴장 등) */
  system?: boolean;
  at: number;
}

export interface SeatView {
  kind: SeatKind;
  name: string;
  units: UnitConfig[];
  side: number;
  ready: boolean;
  connected: boolean;
  /** 이 글을 받는 사람의 자리 */
  you: boolean;
  host: boolean;
  /** 대표 칭호 이름 [제안] */
  badge?: string;
  /** 소환사 명함 글 (숨겼거나 예전 버전이면 없음) [제안 2026-12-30] */
  card?: string;
  /** 방을 열어 둔 채 다른 화면에 있음 [제안 2026-12-30] (예전 서버엔 없음) */
  busy?: Busy;
}

/** 봇과 한 판 하는 중 · 판 기록을 보는 중 */
export type Busy = 'game' | 'replay';

export interface RoomView {
  id: string;
  number: number;
  title: string;
  settings: RoomSettings;
  seats: SeatView[];
  phase: 'waiting' | 'playing';
  locked: boolean;
  /** 자리 없이 구경하는 사람 이름 (예전 서버엔 없음) */
  spectators?: string[];
  /** 연전 진행 [제안]: 모두 몇 판, 끝난 판 수, 지금까지 순위표 */
  series?: { total: number; played: number; table: { name: string; points: number; place: number }[] };
}

export interface GameStart {
  seed: number;
  config: GameConfig;
  /** 사람 플레이어 번호 */
  humans: number[];
  /** 이 글을 받는 사람의 플레이어 번호 (구경이면 null) */
  you: number | null;
  /** 지금까지의 행동 (다시 들어오면 이만큼 바로 돌림) */
  actions: Action[];
  turnTime: number | null;
  botLevel: BotLevel;
  /** 연전이면 이 판 전까지의 결과 [제안] */
  series?: Series;
}

export type LobbyIn =
  | { t: 'chat'; text: string; to?: string }
  | { t: 'create'; title: string; password?: string }
  /** friends: 친구 이름 (친구가 있는 방을 먼저 고름) [제안] */
  | { t: 'quick'; friends?: string[] }
  /** 대기실에 있는 사람을 내 방으로 부름 [제안] (비밀방이면 비밀번호도 함께) */
  | { t: 'invite'; to: string; roomId: string; password?: string }
  /** 모임 시간 약속하기·거두기 [제안 2026-12-30] */
  | { t: 'meet'; at: number; on: boolean }
  /** 신고 [제안 2026-12-31]: 이름과 까닭 번호 (complaint.ts) */
  | { t: 'complain'; name: string; reason: number };

export type LobbyOut =
  | { t: 'welcome'; name: string; rooms: RoomSummary[]; users: string[]; chat: ChatLine[]; badges?: Record<string, string>; meets?: MeetView[] }
  | { t: 'meets'; meets: MeetView[] }
  | { t: 'rooms'; rooms: RoomSummary[] }
  | { t: 'users'; users: string[]; badges?: Record<string, string> }
  | { t: 'chat'; line: ChatLine }
  | { t: 'go'; roomId: string; password?: string }
  /** 누가 나를 방으로 부름 [제안] */
  | { t: 'invite'; from: string; roomId: string; number: number; title: string; password?: string }
  /** 신고를 받았음 */
  | { t: 'complained'; name: string }
  | { t: 'error'; text: string };

export type RoomIn =
  | { t: 'settings'; settings: RoomSettings }
  | { t: 'seat-kind'; seat: number; kind: 'bot' | 'empty' }
  /** 방장이 사람을 내보냄 (대기 중에만). 내보낸 사람은 이 방에 다시 못 들어옴 */
  | { t: 'kick'; seat: number }
  /** 방장을 다른 사람(그 자리의 사람)에게 넘김 */
  | { t: 'host'; seat: number }
  | { t: 'formation'; units: UnitConfig[] }
  | { t: 'side'; seat: number }
  | { t: 'ready'; ready: boolean }
  | { t: 'start' }
  | { t: 'chat'; text: string }
  | { t: 'complain'; name: string; reason: number }
  /** 대기 중에 다른 화면으로 감·돌아옴 [제안 2026-12-30] */
  | { t: 'busy'; what: Busy | null }
  | { t: 'act'; at: number; action: Action }
  | { t: 'synced'; at: number };

export type RoomOut =
  | { t: 'room'; room: RoomView }
  | { t: 'chat'; line: ChatLine }
  | { t: 'complained'; name: string }
  | { t: 'error'; text: string }
  | { t: 'game'; game: GameStart }
  | { t: 'action'; at: number; action: Action; auto?: boolean }
  /** 사람 차례 시계: 이 행동 번호에서 남은 초 */
  | { t: 'clock'; at: number; seconds: number }
  | { t: 'ended' }
  /** 들어오지 못함 (방이 없음·비밀번호·자리 없음) */
  | { t: 'denied'; text: string };

/** 이름·제목 다듬기: 앞뒤 공백, 제어 문자 빼고 길이 자름 */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, '').trim().slice(0, max);
}

/** 사람이 보는 글(채팅·이름·방 제목): 다듬고 욕설을 ＊로 가림 [제안] */
export function cleanChat(v: unknown, max: number): string {
  return maskProfanity(cleanText(v, max));
}

/** 받은 글을 JSON으로 (크기·모양이 이상하면 null) */
export function parseMessage(raw: unknown): { t: string } & Record<string, unknown> | null {
  if (typeof raw !== 'string' || raw.length > MESSAGE_MAX) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === 'object' && typeof (v as { t?: unknown }).t === 'string' ? (v as { t: string } & Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
