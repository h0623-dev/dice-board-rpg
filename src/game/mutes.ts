// 말 가리기 [제안 2026-12-29]: 고른 사람의 말·귓속말·방으로 부르기를 이 기기에서만 숨김. 상대에게는 알리지 않고 서버도 모름.
// 친구 목록처럼 이름으로 기억하므로, 그 사람이 이름을 바꾸면 다시 보임.
import type { ChatLine } from '../net/protocol';

const KEY = 'dbr-mutes';
export const MUTES_MAX = 100;

export function loadMutes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 40).slice(0, MUTES_MAX) : [];
  } catch {
    return [];
  }
}

/** 가렸으면 풀고, 아니면 가림. 가렸으면 true */
export function toggleMute(name: string): boolean {
  const list = loadMutes();
  const on = !list.includes(name);
  try {
    localStorage.setItem(KEY, JSON.stringify(on ? [name, ...list].slice(0, MUTES_MAX) : list.filter((n) => n !== name)));
  } catch {
    /* 막힌 브라우저 */
  }
  return on;
}

/** 이 말을 보여도 되는지. 알림 글과 내가 한 말은 늘 보임 */
export function heard(l: ChatLine, me: string, muted: readonly string[]): boolean {
  return !!l.system || l.from === me || !muted.includes(l.from);
}

/** 가리기 창에 늘어놓을 사람: 최근에 말한 사람부터, 그다음 여기 있는 사람, 끝에 이미 가려 둔 사람 (나는 뺌) */
export function talkers(lines: readonly ChatLine[], here: readonly string[], me: string, muted: readonly string[]): string[] {
  const spoke = lines.filter((l) => !l.system).map((l) => l.from).reverse();
  return [...new Set([...spoke, ...here, ...muted])].filter((n) => n && n !== me);
}
