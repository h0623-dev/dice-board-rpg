// 온라인 방 초대 주소 [제안] (2026-12-15): 게임 주소 뒤에 ?room=방번호(&pw=비밀번호)
// 브라우저·DOM 없이 글자만 다룸 (시험용).

/** 서버가 받는 방 번호 모양 (server/src/worker.ts ROOM_ID와 같음) */
export const ROOM_ID = /^[a-z0-9]{6,20}$/;
const PW_MAX = 40;

export interface Invite {
  roomId: string;
  password: string;
}

/** 주소의 ?뒤 부분에서 초대를 읽음. 모양이 틀리면 null */
export function parseInvite(search: string): Invite | null {
  const q = new URLSearchParams(search);
  const roomId = q.get('room') ?? '';
  if (!ROOM_ID.test(roomId)) return null;
  const password = (q.get('pw') ?? '').slice(0, PW_MAX);
  return { roomId, password };
}

/** 게임 주소만 (쿼리·#·처리방침 파일 이름 없앰) */
export const homeUrl = (base: string): string => base.split(/[?#]/)[0].replace(/\/privacy(\.html)?$/, '/');

/** 초대 주소: 게임 주소(쿼리·# 없앰) + ?room=…(&pw=…) */
export function inviteUrl(base: string, inv: Invite): string {
  const q = new URLSearchParams({ room: inv.roomId });
  if (inv.password) q.set('pw', inv.password);
  return `${homeUrl(base)}?${q.toString()}`;
}

/** 판 다시보기 주소 (?watch=번호) [제안]. 모양이 틀리면 null */
export function parseWatch(search: string): string | null {
  const id = new URLSearchParams(search).get('watch') ?? '';
  return /^[a-z0-9]{10}$/.test(id) ? id : null;
}

/** 다시보기 주소: 게임 주소(쿼리·# 없앰) + ?watch=… */
export function watchUrl(base: string, id: string): string {
  return `${homeUrl(base)}?watch=${encodeURIComponent(id)}`;
}

/** 도전장 주소 [제안 2026-12-29]: 다시보기 주소 + &duel=자리. 모르는 옛 버전에서는 그냥 다시보기로 열림 */
export function duelUrl(watch: string, seat: number): string {
  return `${watch}&duel=${seat}`;
}

/** 도전장이면 겨룰 자리 (0~7), 아니면 null */
export function parseDuel(search: string): number | null {
  const v = new URLSearchParams(search).get('duel') ?? '';
  return parseWatch(search) && /^[0-7]$/.test(v) ? Number(v) : null;
}

/** 초대·다시보기·편성을 읽은 뒤 주소창에서 지울 때 남길 주소 (다른 쿼리는 그대로) */
export function withoutInvite(search: string): string {
  const q = new URLSearchParams(search);
  q.delete('room');
  q.delete('pw');
  q.delete('watch');
  q.delete('duel');
  q.delete('team');
  q.delete('map');
  const s = q.toString();
  return s ? `?${s}` : '';
}
