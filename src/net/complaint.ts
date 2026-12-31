// 신고 [제안 2026-12-31]: 채팅이 있는 게임이면 꼭 있어야 하는 것 (구글 플레이 「사용자가 만든 콘텐츠」 조건).
// 서버가 사람마다 최근에 한 말 몇 줄을 기억해 두었다가, 신고가 들어오면 그 말을 함께 적음 (신고한 사람이 지어낼 수 없게).
// 서로 다른 세 사람이 신고하면 잠깐 말을 못 하게 함. 적어 둔 신고는 30일 뒤 지움.
import { NAME_MAX, cleanText } from './protocol';

/** 까닭. 번호로 주고받으므로 순서를 바꾸지 말고 끝에 더함 */
export const COMPLAINT_REASONS = ['욕설·비하하는 말', '성적인 말', '광고·도배', '개인정보를 묻거나 퍼뜨림', '이름이 나빠요', '일부러 놀이를 망쳐요'] as const;

export const COMPLAINT_KEEP = 30 * 86_400_000;
export const COMPLAINT_MAX = 300;
/** 이만큼의 서로 다른 사람이 */
export const HUSH_VOICES = 3;
/** 이 시간 안에 신고하면 */
export const HUSH_WINDOW = 10 * 60_000;
/** 이만큼 말을 못 함 */
export const HUSH_TIME = 10 * 60_000;
/** 한 사람이 HUSH_WINDOW 동안 보낼 수 있는 신고 수 */
export const COMPLAINT_LIMIT = 5;
const LINES = 6;
const TRACES = 300;

export interface Complaint {
  at: number;
  /** 대기실 또는 몇 번 방 */
  where: string;
  target: string;
  /** 신고당한 사람의 기기 번호 (이름을 바꿔도 알아보게) */
  client: string;
  reason: number;
  /** 신고당한 사람이 최근에 한 말 (서버가 기억한 것) */
  lines: { text: string; at: number }[];
}

interface Trace {
  client: string;
  lines: { text: string; at: number }[];
  /** 신고한 기기와 때 */
  voices: Map<string, number>;
  hushUntil: number;
}

export class TalkWatch {
  private readonly traces = new Map<string, Trace>();
  /** 신고한 기기마다 최근 신고한 때 */
  private readonly sent = new Map<string, number[]>();

  constructor(private readonly where: string) {}

  /** 들어온 사람을 기억 (말을 안 해도 이름으로 신고할 수 있게). 이름이 같아도 기기가 다르면 새로 */
  seen(client: string, name: string): void {
    const t = this.traces.get(name);
    if (t?.client === client) return;
    this.traces.delete(name);
    this.traces.set(name, { client, lines: [], voices: new Map(), hushUntil: 0 });
    if (this.traces.size > TRACES) this.traces.delete(this.traces.keys().next().value!);
  }

  /** 한 말을 기억 (귓속말도). 가려지기 전의 글이 아니라 보낸 그대로의 화면 글 */
  heard(client: string, name: string, text: string, at: number): void {
    this.seen(client, name);
    const t = this.traces.get(name)!;
    t.lines.push({ text, at });
    if (t.lines.length > LINES) t.lines.shift();
  }

  /** 말을 못 하는 사람이면 남은 시간(밀리초), 아니면 0 */
  hushed(client: string, now: number): number {
    let left = 0;
    for (const t of this.traces.values()) if (t.client === client) left = Math.max(left, t.hushUntil - now);
    return Math.max(0, left);
  }

  /** 신고 받기. 적어 둘 신고를 돌려주고, 받을 수 없으면 까닭 글 */
  complain(by: string, rawName: unknown, reason: unknown, now: number): Complaint | string {
    const name = cleanText(rawName, NAME_MAX + 4);
    const t = this.traces.get(name);
    if (!t) return `${name || '그'} 님을 찾지 못했어요`;
    if (t.client === by) return '나는 신고할 수 없어요';
    if (typeof reason !== 'number' || !COMPLAINT_REASONS[reason]) return '까닭을 골라 주세요';
    const mine = (this.sent.get(by) ?? []).filter((x) => now - x < HUSH_WINDOW);
    if (now - (t.voices.get(by) ?? -Infinity) < HUSH_WINDOW) return '이미 신고했어요';
    if (mine.length >= COMPLAINT_LIMIT) return '잠시 뒤에 다시 신고해 주세요';
    this.sent.set(by, [...mine, now]);
    if (this.sent.size > TRACES) this.sent.delete(this.sent.keys().next().value!);
    t.voices.set(by, now);
    for (const [who, at] of t.voices) if (now - at >= HUSH_WINDOW) t.voices.delete(who);
    if (t.voices.size >= HUSH_VOICES) t.hushUntil = now + HUSH_TIME;
    return { at: now, where: this.where, target: name, client: t.client, reason, lines: t.lines.slice() };
  }
}

/** 말을 못 할 때 보여 줄 글 */
export const hushText = (left: number): string => `여러 사람이 신고해서 ${Math.max(1, Math.ceil(left / 60_000))}분 동안 말할 수 없어요`;

/** 저장해 둔 신고를 읽음. 기간이 지난 것과 모양이 틀린 것은 버리고, 넘치면 오래된 것부터 버림 */
export function pruneComplaints(v: unknown, now: number): Complaint[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((c): c is Complaint => !!c && typeof c === 'object' && typeof c.at === 'number' && typeof c.target === 'string' && Array.isArray(c.lines) && !!COMPLAINT_REASONS[c.reason] && now - c.at < COMPLAINT_KEEP)
    .slice(-COMPLAINT_MAX);
}

/** 운영자가 막은 기기인지. list는 기기 번호 앞자리들을 쉼표로 (6자보다 짧은 것은 엉뚱한 사람까지 막으므로 무시) */
export function blockedClient(client: string, list: string | undefined): boolean {
  return (list ?? '').split(',').map((x) => x.trim()).some((x) => x.length >= 6 && client.startsWith(x));
}
