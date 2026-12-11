import type { AbilityRef, Attribute, ChessmanDef, Grade, Stat } from '../types';

/** 일반 체스맨 어빌리티는 속성으로 정해짐 [원작] 검=공격, 지팡이=방어, 원반=이동, 성배=지력 */
export const ATTRIBUTE_ABILITY_STAT: Record<Exclude<Attribute, 'none'>, Stat> = {
  sword: 'attack',
  wand: 'defense',
  disk: 'move',
  cup: 'intellect',
};

const general = (stat: Stat, grade: Grade): AbilityRef => ({ kind: 'general', stat, grade });

/** 기획서 4-5 샘플 체스맨 18종 + 4-6 새 체스맨 12종 = 30종 (전부 오리지널, 이름은 테마 A안 「등불 전쟁 연대기」). 수치 = 이동/공격/방어/지력 */
export const CHESSMEN: readonly ChessmanDef[] = [
  // 기본형 (무속성, 50 GP, 이동 D)
  { id: 'trainee-spear', name: '야경꾼 창병', tier: 'basic', attribute: 'none', move: 1, attack: 2, defense: 1, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-shield', name: '문지기 방패병', tier: 'basic', attribute: 'none', move: 1, attack: 1, defense: 2, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-mage', name: '등불 수련생', tier: 'basic', attribute: 'none', move: 1, attack: 1, defense: 1, intellect: 2, ability: general('move', 'D') },
  { id: 'trainee-scout', name: '굴뚝 꼬마', tier: 'basic', attribute: 'none', move: 2, attack: 1, defense: 1, intellect: 1, ability: general('move', 'D') },
  // 일반
  { id: 'escar', name: '현상금 사냥꾼 에스카', tier: 'normal', attribute: 'sword', move: 1, attack: 2, defense: 2, intellect: 1, ability: general('attack', 'C') },
  { id: 'ragen', name: '검은 결투가 라겐', tier: 'normal', attribute: 'sword', move: 1, attack: 3, defense: 2, intellect: 1, ability: general('attack', 'B') },
  { id: 'toan', name: '장송곡 악사 토안', tier: 'normal', attribute: 'cup', move: 1, attack: 1, defense: 1, intellect: 3, ability: general('intellect', 'C') },
  { id: 'mirel', name: '회색 수녀 미렐', tier: 'normal', attribute: 'cup', move: 2, attack: 1, defense: 2, intellect: 3, ability: general('intellect', 'B') },
  { id: 'belk', name: '맹세 기사 벨크', tier: 'normal', attribute: 'wand', move: 1, attack: 2, defense: 3, intellect: 1, ability: general('defense', 'B') },
  { id: 'orsi', name: '결계 마녀 오르시', tier: 'normal', attribute: 'wand', move: 1, attack: 2, defense: 3, intellect: 2, ability: general('defense', 'B') },
  { id: 'kay', name: '지붕 전령 케이', tier: 'normal', attribute: 'disk', move: 2, attack: 1, defense: 1, intellect: 1, ability: general('move', 'C') },
  { id: 'haran', name: '사막 망명자 하란', tier: 'normal', attribute: 'disk', move: 2, attack: 2, defense: 3, intellect: 1, ability: general('move', 'B') },
  // 일반 (테마 A안 새 체스맨, 기획서 4-6 — 사용자 확정 2026-12-11)
  { id: 'gren', name: '묘지기 검사 그렌', tier: 'normal', attribute: 'sword', move: 1, attack: 3, defense: 1, intellect: 1, ability: general('attack', 'C') },
  { id: 'mariel', name: '약재상 마리엘', tier: 'normal', attribute: 'cup', move: 2, attack: 1, defense: 1, intellect: 2, ability: general('intellect', 'C') },
  { id: 'ur', name: '성당 종지기 우르', tier: 'normal', attribute: 'wand', move: 1, attack: 1, defense: 3, intellect: 1, ability: general('defense', 'C') },
  { id: 'sel', name: '가면 경비 셀', tier: 'normal', attribute: 'wand', move: 1, attack: 2, defense: 2, intellect: 1, ability: general('defense', 'C') },
  { id: 'dol', name: '마차 몰이꾼 돌', tier: 'normal', attribute: 'disk', move: 2, attack: 1, defense: 2, intellect: 1, ability: general('move', 'C') },
  { id: 'vivian', name: '은탄 사수 비비안', tier: 'normal', attribute: 'sword', move: 1, attack: 4, defense: 1, intellect: 2, ability: general('attack', 'B') },
  { id: 'ophel', name: '거울 점술가 오필', tier: 'normal', attribute: 'cup', move: 1, attack: 1, defense: 2, intellect: 4, ability: general('intellect', 'B') },
  { id: 'giselle', name: '시계탑 기술자 지젤', tier: 'normal', attribute: 'disk', move: 2, attack: 2, defense: 1, intellect: 3, ability: general('move', 'B') },
  // 영웅 (전용 어빌리티)
  { id: 'astel', name: '회색 순례자 아스텔', tier: 'hero', attribute: 'disk', move: 1, attack: 4, defense: 4, intellect: 2, ability: { kind: 'unique', id: 'flash-leap' } },
  { id: 'serin', name: '등불의 예언자 세린', tier: 'hero', attribute: 'cup', move: 2, attack: 1, defense: 2, intellect: 5, ability: { kind: 'unique', id: 'star-wisdom' } },
  { id: 'graum', name: '성벽 공작 그라움', tier: 'hero', attribute: 'wand', move: 2, attack: 2, defense: 4, intellect: 3, ability: { kind: 'unique', id: 'unbreakable-wall' } },
  { id: 'rokan', name: '첫 등불 기사 로칸', tier: 'hero', attribute: 'sword', move: 1, attack: 4, defense: 3, intellect: 2, ability: { kind: 'unique', id: 'shatter-strike' } },
  { id: 'nia', name: '꿈길의 니아', tier: 'hero', attribute: 'disk', move: 2, attack: 4, defense: 2, intellect: 3, ability: { kind: 'unique', id: 'dimension-walk' } },
  { id: 'luciel', name: '백야의 성녀 루시엘', tier: 'hero', attribute: 'cup', move: 2, attack: 1, defense: 3, intellect: 4, ability: { kind: 'card', item: 'truce-flag' } },
  { id: 'bael', name: '연금술사 바엘', tier: 'hero', attribute: 'wand', move: 1, attack: 2, defense: 4, intellect: 3, ability: { kind: 'card', item: 'swap' } },
  { id: 'bardos', name: '그림자 군주 바르도스', tier: 'hero', attribute: 'sword', move: 2, attack: 5, defense: 3, intellect: 2, ability: { kind: 'unique', id: 'black-iron' } },
  // 마물 카드 (그림자 군단 수문장의 체스맨판, 전용 어빌리티) — 능력치 조건은 원작 자료가 없어 일반 B급과 같은 합 8 [제안, 사용자 확정 2026-12-11]
  { id: 'scorched-hand', name: '그을린 손', tier: 'monster', attribute: 'none', move: 1, attack: 3, defense: 3, intellect: 1, ability: { kind: 'unique', id: 'raider' } },
  { id: 'belfry-gargoyle', name: '종탑의 석상 괴물', tier: 'monster', attribute: 'wand', move: 1, attack: 2, defense: 4, intellect: 1, ability: { kind: 'unique', id: 'gatekeeper' } },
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
