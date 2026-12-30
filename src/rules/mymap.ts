import { MAPS } from './data/maps';
import { isGate, type MapDef, type TileDef, type TileId } from './map';
import type { Rng } from './rng';
import type { TileKind } from './tiles';

/**
 * 내 맵 [제안 2026-12-30]: 있는 맵의 길은 그대로 두고 칸 종류만 바꿔 만든 맵.
 * 맵 번호(id) 안에 바꾼 칸과 이름이 모두 들어 있어서, 번호만 있으면 어디서나 같은 맵이 됨
 * (하다 만 판·다시보기·온라인 방·친구에게 보낸 주소에 따로 저장할 것이 없음).
 * 번호 모양: my.<바탕 맵>.<칸 순번 36진수 두 글자 + 종류 한 글자>….<이름>
 */
const HEAD = 'my';
export const MY_MAP_NAME_MAX = 12;
export const MY_MAP_NAME = '내 맵';

/** 놓을 수 있는 칸. 번호의 글자가 이 순서라서, 순서를 바꾸면 예전에 만든 맵이 달라짐 → 새 종류는 맨 뒤에만 */
export const PAINTS: readonly TileKind[] = [
  'empty',
  'dash3',
  'dash4',
  'chest',
  'luck',
  'blessing',
  'mana-spring',
  'mana-trial',
  'arena',
  'attr-sword',
  'attr-cup',
  'attr-wand',
  'attr-disk',
  'mystery',
  'whim',
  'jail',
  'curse',
  'misfortune',
  'crossroads',
];
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/** 바꾼 칸 (바탕 맵과 다른 것만) */
export type MapEdits = Readonly<Record<TileId, TileKind>>;

/** 바꿀 수 있는 칸인가: 출발·도착·관문은 길이 이어지는 자리라 그대로 둠 */
export function canPaint(t: TileDef): boolean {
  return t.kind !== 'start' && t.kind !== 'goal' && !isGate(t.kind);
}

export function isMyMap(id: string): boolean {
  return id.startsWith(`${HEAD}.`);
}

/** 바탕 맵 번호 (내 맵이 아니면 그대로). 지형 그림·장 이야기를 찾을 때 */
export function baseMapId(id: string): string {
  return isMyMap(id) ? (id.split('.')[1] ?? id) : id;
}

/** 이름 다듬기: 번호를 나누는 점과 줄바꿈을 빼고, 비면 「내 맵」 */
export function myMapName(raw: string): string {
  const s = [...raw.replace(/[.\s\u0000-\u001f\u200b-\u200f\u2028-\u202e\ufeff]+/g, ' ').trim()].slice(0, MY_MAP_NAME_MAX).join('').trim();
  return s || MY_MAP_NAME;
}

/** 바탕 맵과 같은 칸·못 바꾸는 칸을 뺀 바뀐 칸만 */
export function cleanEdits(base: MapDef, edits: MapEdits): Record<TileId, TileKind> {
  const out: Record<TileId, TileKind> = {};
  for (const t of base.tiles) {
    const k = edits[t.id];
    if (k && k !== t.kind && canPaint(t) && PAINTS.includes(k)) out[t.id] = k;
  }
  return out;
}

export function myMapId(base: MapDef, edits: MapEdits, name: string): string {
  const clean = cleanEdits(base, edits);
  const code = base.tiles.flatMap((t, i) => (clean[t.id] ? [i.toString(36).padStart(2, '0') + LETTERS[PAINTS.indexOf(clean[t.id])]] : [])).join('');
  return [HEAD, base.id, code, myMapName(name)].join('.');
}

export interface MyMap {
  base: MapDef;
  edits: Record<TileId, TileKind>;
  name: string;
}

/** 맵 번호 → 바탕 맵·바꾼 칸·이름. 모양이 조금이라도 다르면 null (온라인·주소로 남이 보낸 글도 옴) */
export function readMyMap(id: string): MyMap | null {
  if (typeof id !== 'string' || id.length > 700 || !isMyMap(id)) return null;
  const [, baseId, code, name, ...rest] = id.split('.');
  const base = MAPS.find((m) => m.id === baseId);
  if (!base || code === undefined || name === undefined || rest.length || code.length % 3) return null;
  const edits: Record<TileId, TileKind> = {};
  for (let i = 0; i < code.length; i += 3) {
    const t = base.tiles[parseInt(code.slice(i, i + 2), 36)];
    const kind = PAINTS[LETTERS.indexOf(code[i + 2])];
    if (!t || !kind) return null;
    edits[t.id] = kind;
  }
  // 같은 맵은 번호도 하나: 다시 적어 똑같지 않으면 받지 않음
  return myMapId(base, edits, name) === id ? { base, edits, name } : null;
}

/** 같은 번호면 같은 물건을 돌려줘야 거리 셈(map.ts)이 다시 돌지 않음 */
const made = new Map<string, MapDef>();

/** 맵 번호 → 맵. 내 맵 번호가 아니거나 틀렸으면 null */
export function myMap(id: string): MapDef | null {
  const old = made.get(id);
  if (old) return old;
  const m = readMyMap(id);
  if (!m) return null;
  const map: MapDef = { ...m.base, id, name: m.name, tiles: m.base.tiles.map((t) => (m.edits[t.id] ? { ...t, kind: m.edits[t.id] } : t)) };
  if (made.size > 60) made.clear();
  made.set(id, map);
  return map;
}

/** 칸 섞기: 바꿀 수 있는 칸끼리 자리를 바꿈 (칸 종류와 수는 그대로) */
export function shuffleEdits(base: MapDef, edits: MapEdits, rng: Rng): Record<TileId, TileKind> {
  const spots = base.tiles.filter(canPaint);
  const kinds = spots.map((t) => edits[t.id] ?? t.kind);
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  return cleanEdits(base, Object.fromEntries(spots.map((t, i) => [t.id, kinds[i]])));
}
