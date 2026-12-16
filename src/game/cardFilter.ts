// 체스맨 카드 거르기·정렬 [제안] (2026-12-16): 도감과 불씨 보관소가 함께 씀.
import { ATTRIBUTE_NAMES, summonCost, type Attribute, type ChessmanDef } from '../rules';

/** 속성 거르기 순서 (null = 모두) */
export const ATTRS: (Attribute | null)[] = [null, 'sword', 'cup', 'wand', 'disk', 'none'];

/** 정렬: 0번은 화면마다의 기본 순서, 나머지는 높은 순 */
export const SORTS: readonly { name: string; key: (c: ChessmanDef) => number }[] = [
  { name: '기본', key: () => 0 },
  { name: '소환수치', key: (c) => summonCost(c) },
  { name: '공격', key: (c) => c.attack },
  { name: '방어', key: (c) => c.defense },
  { name: '지력', key: (c) => c.intellect },
  { name: '이동', key: (c) => c.move },
];

export function nextAttr(a: Attribute | null): Attribute | null {
  return ATTRS[(ATTRS.indexOf(a) + 1) % ATTRS.length];
}

export function attrLabel(a: Attribute | null): string {
  return a === null ? '속성 · 모두' : `속성 · ${ATTRIBUTE_NAMES[a]}`;
}

/** 거른 뒤 정렬 (같으면 들어온 순서 그대로) */
export function filterCards(list: readonly ChessmanDef[], attr: Attribute | null, sort: number): ChessmanDef[] {
  const key = (SORTS[sort] ?? SORTS[0]).key;
  return list
    .filter((c) => attr === null || c.attribute === attr)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => key(b.c) - key(a.c) || a.i - b.i)
    .map((x) => x.c);
}
