import { markDirty } from './cloud';
// 친구 목록 [제안]: 로그인이 없어 이름으로만 기억 (이 기기에만 저장). 계정이 생기면 계정으로 옮김.
const KEY = 'dbr-friends';
export const FRIENDS_MAX = 50;

export function loadFriends(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 40).slice(0, FRIENDS_MAX) : [];
  } catch {
    return [];
  }
}

function store(list: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    markDirty();
  } catch {
    /* 막힌 브라우저 */
  }
}

/** 친구면 빼고 아니면 넣음. 넣었으면 true */
export function toggleFriend(name: string): boolean {
  const list = loadFriends();
  if (list.includes(name)) {
    store(list.filter((n) => n !== name));
    return false;
  }
  store([name, ...list].slice(0, FRIENDS_MAX));
  return true;
}
