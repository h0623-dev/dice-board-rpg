import type { Attribute } from '../types';

/** 수문장(몬스터) = 테마 A안의 「그림자 군단」. 움직이지 않고 방어만 한다 [원작 등급 구조, 이름 새로] */
export interface KeeperDef {
  id: string;
  name: string;
  grade: 'A' | 'B' | 'C';
  /** 방어 주사위 개수 */
  defense: number;
  attribute: Attribute;
}

export const KEEPERS: readonly KeeperDef[] = [
  { id: 'sting-wasp', name: '재 날벌레 떼', grade: 'C', defense: 1, attribute: 'none' },
  { id: 'cave-bat', name: '종탑 박쥐 떼', grade: 'C', defense: 1, attribute: 'none' },
  { id: 'squishy', name: '그을음 덩어리', grade: 'C', defense: 1, attribute: 'none' },
  { id: 'armor-bug', name: '녹슨 투구벌레', grade: 'C', defense: 2, attribute: 'none' },
  { id: 'wandering-dead', name: '꺼진 등불 망령', grade: 'C', defense: 2, attribute: 'none' },
  { id: 'skeleton', name: '그림자 병졸', grade: 'C', defense: 2, attribute: 'none' },
  { id: 'rock-giant', name: '종탑의 석상 괴물', grade: 'B', defense: 3, attribute: 'none' },
  { id: 'three-viper', name: '안개 뱀', grade: 'B', defense: 3, attribute: 'none' },
  { id: 'bog-beast', name: '그을린 손', grade: 'B', defense: 3, attribute: 'none' },
  { id: 'wisp', name: '도깨비 등불', grade: 'B', defense: 3, attribute: 'cup' },
  { id: 'abyss-knight', name: '그림자 성기사', grade: 'A', defense: 4, attribute: 'wand' },
  { id: 'shadow-hound', name: '그림자 사냥개', grade: 'A', defense: 4, attribute: 'none' },
  { id: 'storm-caster', name: '안개 마술사', grade: 'A', defense: 5, attribute: 'wand' },
  { id: 'blade-wraith', name: '그림자 장군', grade: 'A', defense: 5, attribute: 'sword' },
  { id: 'ancient-colossus', name: '안개 용', grade: 'A', defense: 6, attribute: 'disk' },
];

export function keeper(id: string): KeeperDef {
  const k = KEEPERS.find((x) => x.id === id);
  if (!k) throw new Error(`없는 수문장: ${id}`);
  return k;
}

/**
 * 소집령으로 부를 수 있는 수문장
 * [원작] 상급 = 최상급 2종, 중급 = 방어 3, 하급 = 방어 2
 * [제안] '최상급 2종'은 방어 5짜리 2종으로 해석
 */
export const SUMMON_DEFENSE: Record<'A' | 'B' | 'C', number> = { A: 5, B: 3, C: 2 };

export function summonPool(grade: 'A' | 'B' | 'C'): KeeperDef[] {
  return KEEPERS.filter((k) => k.defense === SUMMON_DEFENSE[grade]);
}
