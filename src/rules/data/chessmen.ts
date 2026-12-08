import type { AbilityRef, Attribute, ChessmanDef, Grade, Stat } from '../types';

/** 일반 체스맨 어빌리티는 속성으로 정해짐 [원작] 검=공격, 지팡이=방어, 원반=이동, 성배=지력 */
export const ATTRIBUTE_ABILITY_STAT: Record<Exclude<Attribute, 'none'>, Stat> = {
  sword: 'attack',
  wand: 'defense',
  disk: 'move',
  cup: 'intellect',
};

const general = (stat: Stat, grade: Grade): AbilityRef => ({ kind: 'general', stat, grade });

/** 기획서 4-5 샘플 체스맨 18종 (전부 오리지널). 수치 = 이동/공격/방어/지력 */
export const CHESSMEN: readonly ChessmanDef[] = [
  // 기본형 (무속성, 50 GP, 이동 D)
  { id: 'trainee-spear', name: '견습 창병', tier: 'basic', attribute: 'none', move: 1, attack: 2, defense: 1, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-shield', name: '견습 방패병', tier: 'basic', attribute: 'none', move: 1, attack: 1, defense: 2, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-mage', name: '견습 술사', tier: 'basic', attribute: 'none', move: 1, attack: 1, defense: 1, intellect: 2, ability: general('move', 'D') },
  { id: 'trainee-scout', name: '견습 척후병', tier: 'basic', attribute: 'none', move: 2, attack: 1, defense: 1, intellect: 1, ability: general('move', 'D') },
  // 일반
  { id: 'escar', name: '용병 에스카', tier: 'normal', attribute: 'sword', move: 1, attack: 2, defense: 2, intellect: 1, ability: general('attack', 'C') },
  { id: 'ragen', name: '결투가 라겐', tier: 'normal', attribute: 'sword', move: 1, attack: 3, defense: 2, intellect: 1, ability: general('attack', 'B') },
  { id: 'toan', name: '방랑 시인 토안', tier: 'normal', attribute: 'cup', move: 1, attack: 1, defense: 1, intellect: 3, ability: general('intellect', 'C') },
  { id: 'mirel', name: '순례 사제 미렐', tier: 'normal', attribute: 'cup', move: 2, attack: 1, defense: 2, intellect: 3, ability: general('intellect', 'B') },
  { id: 'belk', name: '서약 기사 벨크', tier: 'normal', attribute: 'wand', move: 1, attack: 2, defense: 3, intellect: 1, ability: general('defense', 'B') },
  { id: 'orsi', name: '수호 마녀 오르시', tier: 'normal', attribute: 'wand', move: 1, attack: 2, defense: 3, intellect: 2, ability: general('defense', 'B') },
  { id: 'kay', name: '바람 전령 케이', tier: 'normal', attribute: 'disk', move: 2, attack: 1, defense: 1, intellect: 1, ability: general('move', 'C') },
  { id: 'haran', name: '사막 기수 하란', tier: 'normal', attribute: 'disk', move: 2, attack: 2, defense: 3, intellect: 1, ability: general('move', 'B') },
  // 영웅 (전용 어빌리티)
  { id: 'astel', name: '은빛 순례자 아스텔', tier: 'hero', attribute: 'disk', move: 1, attack: 4, defense: 4, intellect: 2, ability: { kind: 'unique', id: 'flash-leap' } },
  { id: 'serin', name: '별읽는 자 세린', tier: 'hero', attribute: 'cup', move: 2, attack: 1, defense: 2, intellect: 5, ability: { kind: 'unique', id: 'star-wisdom' } },
  { id: 'graum', name: '성채 영주 그라움', tier: 'hero', attribute: 'wand', move: 2, attack: 2, defense: 4, intellect: 3, ability: { kind: 'unique', id: 'unbreakable-wall' } },
  { id: 'rokan', name: '파쇄 기사 로칸', tier: 'hero', attribute: 'sword', move: 1, attack: 4, defense: 3, intellect: 2, ability: { kind: 'unique', id: 'shatter-strike' } },
  { id: 'nia', name: '차원 방랑자 니아', tier: 'hero', attribute: 'disk', move: 2, attack: 4, defense: 2, intellect: 3, ability: { kind: 'unique', id: 'dimension-walk' } },
  { id: 'bardos', name: '흑철 군주 바르도스', tier: 'hero', attribute: 'sword', move: 2, attack: 5, defense: 3, intellect: 2, ability: { kind: 'unique', id: 'black-iron' } },
];

const BY_ID = new Map(CHESSMEN.map((c) => [c.id, c]));

export function chessman(id: string): ChessmanDef {
  const c = BY_ID.get(id);
  if (!c) throw new Error(`없는 체스맨: ${id}`);
  return c;
}

export function statSum(c: ChessmanDef): number {
  return c.move + c.attack + c.defense + c.intellect;
}
