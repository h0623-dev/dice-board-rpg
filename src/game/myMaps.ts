// 내 맵 목록 [제안 2026-12-30]: 맵 번호 글만 이 기기에 저장 (맵 내용은 번호 안에 다 들어 있음)
import { baseMapId, myMapId, readMyMap } from '../rules';
import { markDirty } from './cloud';
import { loadLobby, storeLobby } from './save';

const KEY = 'dbr-mymaps';
export const MAX_MY_MAPS = 5;

/** 저장된 글 → 맵 번호 목록. 틀린 번호와 겹친 번호는 뺌 */
export function parseMyMapList(raw: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((id): id is string => typeof id === 'string' && !!readMyMap(id)))].slice(0, MAX_MY_MAPS);
  } catch {
    return [];
  }
}

export function loadMyMaps(): string[] {
  try {
    return parseMyMapList(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

export function storeMyMaps(list: readonly string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    markDirty();
  } catch {
    // 막힌 브라우저: 이번만
  }
}

/** 목록에 있는 맵과 겹치지 않는 이름: 내 맵, 내 맵 2, 내 맵 3 … */
export function freshName(list: readonly string[], want: string): string {
  const used = new Set(list.map((id) => readMyMap(id)?.name));
  if (!used.has(want)) return want;
  for (let n = 2; ; n++) if (!used.has(`${want} ${n}`)) return `${want} ${n}`;
}

/** 받은 맵을 목록에 넣음. 이미 있으면 그대로, 꽉 찼으면 null */
export function addMyMap(list: readonly string[], id: string): string[] | null {
  if (list.includes(id)) return [...list];
  return list.length >= MAX_MY_MAPS ? null : [...list, id];
}

/** 대기방에서 고른 맵이 고쳐지거나 지워졌으면 따라 바꿈 (지우면 바탕 맵으로) */
export function followLobby(before: string, after: string | null, room: { mapId: string } | null): void {
  const next = after ?? baseMapId(before);
  if (room?.mapId === before) room.mapId = next;
  const saved = loadLobby(1);
  if (saved?.room.mapId === before) storeLobby({ ...saved, room: { ...saved.room, mapId: next } });
}

/** 이름만 바꾼 번호 */
export function renamed(id: string, name: string): string {
  const m = readMyMap(id);
  return m ? myMapId(m.base, m.edits, name) : id;
}
