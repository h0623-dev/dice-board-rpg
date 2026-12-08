import type { Attribute } from '../types';

/** 수문장(몬스터). 움직이지 않고 방어만 한다 [원작 등급 구조, 이름 새로] */
export interface KeeperDef {
  id: string;
  name: string;
  grade: 'A' | 'B' | 'C';
  /** 방어 주사위 개수 */
  defense: number;
  attribute: Attribute;
}

export const KEEPERS: readonly KeeperDef[] = [
  { id: 'sting-wasp', name: '독침벌', grade: 'C', defense: 1, attribute: 'none' },
  { id: 'cave-bat', name: '동굴박쥐', grade: 'C', defense: 1, attribute: 'none' },
  { id: 'squishy', name: '물컹이', grade: 'C', defense: 1, attribute: 'none' },
  { id: 'armor-bug', name: '갑옷벌레', grade: 'C', defense: 2, attribute: 'none' },
  { id: 'wandering-dead', name: '떠도는 망자', grade: 'C', defense: 2, attribute: 'none' },
  { id: 'skeleton', name: '해골 병사', grade: 'C', defense: 2, attribute: 'none' },
  { id: 'rock-giant', name: '바위 거인', grade: 'B', defense: 3, attribute: 'none' },
  { id: 'three-viper', name: '세 갈래 독사', grade: 'B', defense: 3, attribute: 'none' },
  { id: 'bog-beast', name: '늪지 괴물', grade: 'B', defense: 3, attribute: 'none' },
  { id: 'wisp', name: '홀림불', grade: 'B', defense: 3, attribute: 'cup' },
  { id: 'abyss-knight', name: '심연 기사', grade: 'A', defense: 4, attribute: 'wand' },
  { id: 'shadow-hound', name: '그림자 사냥개', grade: 'A', defense: 4, attribute: 'none' },
  { id: 'storm-caster', name: '폭풍 술사', grade: 'A', defense: 5, attribute: 'wand' },
  { id: 'blade-wraith', name: '검귀', grade: 'A', defense: 5, attribute: 'sword' },
  { id: 'ancient-colossus', name: '고대 기계 거인', grade: 'A', defense: 6, attribute: 'disk' },
];

export function keeper(id: string): KeeperDef {
  const k = KEEPERS.find((x) => x.id === id);
  if (!k) throw new Error(`없는 수문장: ${id}`);
  return k;
}

/**
 * 소환장으로 부를 수 있는 수문장
 * [원작] 상급 = 최상급 2종, 중급 = 방어 3, 하급 = 방어 2
 * [제안] '최상급 2종'은 방어 5짜리 2종으로 해석
 */
export const SUMMON_DEFENSE: Record<'A' | 'B' | 'C', number> = { A: 5, B: 3, C: 2 };

export function summonPool(grade: 'A' | 'B' | 'C'): KeeperDef[] {
  return KEEPERS.filter((k) => k.defense === SUMMON_DEFENSE[grade]);
}
