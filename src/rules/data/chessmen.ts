import type { AbilityRef, Attribute, ChessmanDef, Grade, Stat } from '../types';

/** 일반 체스맨 어빌리티는 속성으로 정해짐 [원작] 검=공격, 지팡이=방어, 원반=이동, 성배=지력 */
export const ATTRIBUTE_ABILITY_STAT: Record<Exclude<Attribute, 'none'>, Stat> = {
  sword: 'attack',
  wand: 'defense',
  disk: 'move',
  cup: 'intellect',
};

const general = (stat: Stat, grade: Grade): AbilityRef => ({ kind: 'general', stat, grade });

/** 기획서 4-5 샘플 18종 + 4-6 새 12종 + 4-7 확장 49종 = 79종 (기본형 9 · 일반 50 · 영웅 16 · 마물 4) (전부 오리지널, 이름은 테마 A안 「등불 전쟁 연대기」). 수치 = 이동/공격/방어/지력 */
export const CHESSMEN: readonly ChessmanDef[] = [
  // 기본형 (무속성, 50 GP, 이동 D)
  { id: 'trainee-spear', name: '야경꾼 창병', tier: 'basic', attribute: 'none', move: 1, attack: 2, defense: 1, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-shield', name: '문지기 방패병', tier: 'basic', attribute: 'none', move: 1, attack: 1, defense: 2, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-mage', name: '등불 수련생', tier: 'basic', attribute: 'none', move: 1, attack: 1, defense: 1, intellect: 2, ability: general('move', 'D') },
  { id: 'trainee-scout', name: '굴뚝 꼬마', tier: 'basic', attribute: 'none', move: 2, attack: 1, defense: 1, intellect: 1, ability: general('move', 'D') },
  // 기본형 (79종 확장, 2026-12-13 [제안])
  { id: 'trainee-archer', name: '성벽 견습 궁수', tier: 'basic', attribute: 'none', move: 1, attack: 2, defense: 1, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-smith', name: '대장간 견습공', tier: 'basic', attribute: 'none', move: 1, attack: 1, defense: 2, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-medic', name: '구호소 견습생', tier: 'basic', attribute: 'none', move: 1, attack: 1, defense: 1, intellect: 2, ability: general('move', 'D') },
  { id: 'trainee-rider', name: '조랑말 우편배달부', tier: 'basic', attribute: 'none', move: 2, attack: 1, defense: 1, intellect: 1, ability: general('move', 'D') },
  { id: 'trainee-lamplighter', name: '거리 점등꾼', tier: 'basic', attribute: 'none', move: 1, attack: 2, defense: 1, intellect: 1, ability: general('move', 'D') },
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
  // 일반 · 검 (79종 확장, 2026-12-13 [제안])
  { id: 'brann', name: '선술집 해결사 브란', tier: 'normal', attribute: 'sword', move: 1, attack: 2, defense: 1, intellect: 2, ability: general('attack', 'C') },
  { id: 'tessa', name: '견습 기사 테사', tier: 'normal', attribute: 'sword', move: 2, attack: 2, defense: 1, intellect: 1, ability: general('attack', 'C') },
  { id: 'ivo', name: '쌍검 광대 이보', tier: 'normal', attribute: 'sword', move: 1, attack: 2, defense: 1, intellect: 1, ability: general('attack', 'C') },
  { id: 'karn', name: '대장장이 검사 칸', tier: 'normal', attribute: 'sword', move: 1, attack: 3, defense: 1, intellect: 1, ability: general('attack', 'C') },
  { id: 'selene', name: '붉은 창기병 셀레네', tier: 'normal', attribute: 'sword', move: 2, attack: 3, defense: 2, intellect: 1, ability: general('attack', 'B') },
  { id: 'darro', name: '용병대장 다로', tier: 'normal', attribute: 'sword', move: 1, attack: 3, defense: 3, intellect: 1, ability: general('attack', 'B') },
  { id: 'mika', name: '화염검 무희 미카', tier: 'normal', attribute: 'sword', move: 1, attack: 4, defense: 1, intellect: 1, ability: general('attack', 'B') },
  { id: 'hugo', name: '처형인 휴고', tier: 'normal', attribute: 'sword', move: 1, attack: 4, defense: 2, intellect: 1, ability: general('attack', 'B') },
  { id: 'lien', name: '사냥개 조련사 리엔', tier: 'normal', attribute: 'sword', move: 2, attack: 3, defense: 1, intellect: 1, ability: general('attack', 'B') },
  // 일반 · 성배 (79종 확장)
  { id: 'pia', name: '성가대 소녀 피아', tier: 'normal', attribute: 'cup', move: 1, attack: 1, defense: 2, intellect: 2, ability: general('intellect', 'C') },
  { id: 'oren', name: '별지도 제작자 오렌', tier: 'normal', attribute: 'cup', move: 1, attack: 1, defense: 1, intellect: 2, ability: general('intellect', 'C') },
  { id: 'hel', name: '묘지 수도사 헬', tier: 'normal', attribute: 'cup', move: 1, attack: 2, defense: 1, intellect: 2, ability: general('intellect', 'C') },
  { id: 'rue', name: '꽃 점술사 루', tier: 'normal', attribute: 'cup', move: 1, attack: 1, defense: 1, intellect: 3, ability: general('intellect', 'C') },
  { id: 'amon', name: '성배 기사 아몬', tier: 'normal', attribute: 'cup', move: 1, attack: 2, defense: 2, intellect: 3, ability: general('intellect', 'B') },
  { id: 'yuna', name: '치유 사제 유나', tier: 'normal', attribute: 'cup', move: 2, attack: 1, defense: 1, intellect: 3, ability: general('intellect', 'B') },
  { id: 'cassius', name: '기억 서기관 카시우스', tier: 'normal', attribute: 'cup', move: 1, attack: 1, defense: 1, intellect: 4, ability: general('intellect', 'B') },
  { id: 'nell', name: '눈먼 예언자 넬', tier: 'normal', attribute: 'cup', move: 2, attack: 2, defense: 1, intellect: 3, ability: general('intellect', 'B') },
  { id: 'ilsa', name: '얼음 술사 일사', tier: 'normal', attribute: 'cup', move: 1, attack: 3, defense: 1, intellect: 3, ability: general('intellect', 'B') },
  // 일반 · 지팡이 (79종 확장)
  { id: 'bram', name: '성문 경비대장 브람', tier: 'normal', attribute: 'wand', move: 1, attack: 1, defense: 2, intellect: 1, ability: general('defense', 'C') },
  { id: 'hilda', name: '약초원 정원사 힐다', tier: 'normal', attribute: 'wand', move: 1, attack: 1, defense: 2, intellect: 2, ability: general('defense', 'C') },
  { id: 'tobin', name: '수레 방벽병 토빈', tier: 'normal', attribute: 'wand', move: 2, attack: 1, defense: 2, intellect: 1, ability: general('defense', 'C') },
  { id: 'greta', name: '돌 조각가 그레타', tier: 'normal', attribute: 'wand', move: 1, attack: 1, defense: 3, intellect: 1, ability: general('defense', 'C') },
  { id: 'osric', name: '거북 방패 기사 오스릭', tier: 'normal', attribute: 'wand', move: 1, attack: 1, defense: 4, intellect: 2, ability: general('defense', 'B') },
  { id: 'mara', name: '덩굴 마녀 마라', tier: 'normal', attribute: 'wand', move: 2, attack: 1, defense: 3, intellect: 2, ability: general('defense', 'B') },
  { id: 'falk', name: '성벽 공병 팔크', tier: 'normal', attribute: 'wand', move: 1, attack: 2, defense: 4, intellect: 1, ability: general('defense', 'B') },
  { id: 'vesna', name: '등불 결계사 베스나', tier: 'normal', attribute: 'wand', move: 1, attack: 1, defense: 3, intellect: 2, ability: general('defense', 'B') },
  // 일반 · 원반 (79종 확장)
  { id: 'pip', name: '수레바퀴 곡예사 핍', tier: 'normal', attribute: 'disk', move: 2, attack: 2, defense: 1, intellect: 1, ability: general('move', 'C') },
  { id: 'rosa', name: '등불 수레꾼 로사', tier: 'normal', attribute: 'disk', move: 2, attack: 1, defense: 1, intellect: 2, ability: general('move', 'C') },
  { id: 'finn', name: '숲 정찰병 핀', tier: 'normal', attribute: 'disk', move: 2, attack: 1, defense: 1, intellect: 1, ability: general('move', 'C') },
  { id: 'otto', name: '지도 상인 오토', tier: 'normal', attribute: 'disk', move: 1, attack: 1, defense: 2, intellect: 2, ability: general('move', 'C') },
  { id: 'zara', name: '사막 원반 무희 자라', tier: 'normal', attribute: 'disk', move: 2, attack: 3, defense: 1, intellect: 1, ability: general('move', 'B') },
  { id: 'leon', name: '황금 기수 레온', tier: 'normal', attribute: 'disk', move: 2, attack: 3, defense: 2, intellect: 1, ability: general('move', 'B') },
  { id: 'nadia', name: '바람 칼날 나디아', tier: 'normal', attribute: 'disk', move: 2, attack: 2, defense: 2, intellect: 2, ability: general('move', 'B') },
  { id: 'brix', name: '태엽 정찰기 기술자 브릭스', tier: 'normal', attribute: 'disk', move: 2, attack: 1, defense: 2, intellect: 2, ability: general('move', 'B') },
  // 영웅 (전용 어빌리티)
  { id: 'astel', name: '회색 순례자 아스텔', tier: 'hero', attribute: 'disk', move: 1, attack: 4, defense: 4, intellect: 2, ability: { kind: 'unique', id: 'flash-leap' } },
  { id: 'serin', name: '등불의 예언자 세린', tier: 'hero', attribute: 'cup', move: 2, attack: 1, defense: 2, intellect: 5, ability: { kind: 'unique', id: 'star-wisdom' } },
  { id: 'graum', name: '성벽 공작 그라움', tier: 'hero', attribute: 'wand', move: 2, attack: 2, defense: 4, intellect: 3, ability: { kind: 'unique', id: 'unbreakable-wall' } },
  { id: 'rokan', name: '첫 등불 기사 로칸', tier: 'hero', attribute: 'sword', move: 1, attack: 4, defense: 3, intellect: 2, ability: { kind: 'unique', id: 'shatter-strike' } },
  { id: 'nia', name: '꿈길의 니아', tier: 'hero', attribute: 'disk', move: 2, attack: 4, defense: 2, intellect: 3, ability: { kind: 'unique', id: 'dimension-walk' } },
  { id: 'luciel', name: '백야의 성녀 루시엘', tier: 'hero', attribute: 'cup', move: 2, attack: 1, defense: 3, intellect: 4, ability: { kind: 'card', item: 'truce-flag' } },
  { id: 'bael', name: '연금술사 바엘', tier: 'hero', attribute: 'wand', move: 1, attack: 2, defense: 4, intellect: 3, ability: { kind: 'card', item: 'swap' } },
  { id: 'bardos', name: '그림자 군주 바르도스', tier: 'hero', attribute: 'sword', move: 2, attack: 5, defense: 3, intellect: 2, ability: { kind: 'unique', id: 'black-iron' } },
  // 영웅 (79종 확장, 2026-12-13 [제안]: 전용 지름길 또는 원작 카드형 목록(기획서 11-3) 안의 카드)
  { id: 'kaelen', name: '진홍 단장 카일렌', tier: 'hero', attribute: 'sword', move: 1, attack: 5, defense: 2, intellect: 2, ability: { kind: 'card', item: 'mirror-spear' } },
  { id: 'vesper', name: '피의 결투 여제 베스퍼', tier: 'hero', attribute: 'sword', move: 2, attack: 4, defense: 2, intellect: 2, ability: { kind: 'card', item: 'odd-brand' } },
  { id: 'aurel', name: '성배 대주교 아우렐', tier: 'hero', attribute: 'cup', move: 1, attack: 2, defense: 3, intellect: 4, ability: { kind: 'card', item: 'truce-flag' } },
  { id: 'lunette', name: '달빛 점성술사 루네트', tier: 'hero', attribute: 'cup', move: 2, attack: 1, defense: 2, intellect: 5, ability: { kind: 'card', item: 'even-brand' } },
  { id: 'theodric', name: '녹철 요새 단장 테오드릭', tier: 'hero', attribute: 'wand', move: 1, attack: 3, defense: 5, intellect: 2, ability: { kind: 'card', item: 'deny' } },
  { id: 'morwen', name: '고목의 마녀 모르웬', tier: 'hero', attribute: 'wand', move: 1, attack: 2, defense: 4, intellect: 4, ability: { kind: 'card', item: 'disrupt-50' } },
  { id: 'soren', name: '황금 원반 단장 소렌', tier: 'hero', attribute: 'disk', move: 2, attack: 4, defense: 3, intellect: 1, ability: { kind: 'unique', id: 'shortcut' } },
  { id: 'elwin', name: '바람의 정찰 대장 엘윈', tier: 'hero', attribute: 'disk', move: 2, attack: 3, defense: 2, intellect: 3, ability: { kind: 'card', item: 'collapse' } },
  // 마물 카드 (그림자 군단 수문장의 체스맨판, 전용 어빌리티) — 능력치 조건은 원작 자료가 없어 일반 B급과 같은 합 8 [제안, 사용자 확정 2026-12-11]
  { id: 'scorched-hand', name: '그을린 손', tier: 'monster', attribute: 'none', move: 1, attack: 3, defense: 3, intellect: 1, ability: { kind: 'unique', id: 'raider' } },
  { id: 'belfry-gargoyle', name: '종탑의 석상 괴물', tier: 'monster', attribute: 'wand', move: 1, attack: 2, defense: 4, intellect: 1, ability: { kind: 'unique', id: 'gatekeeper' } },
  // 마물 (79종 확장 [제안]: 카드형)
  { id: 'fog-wraith', name: '안개 망령', tier: 'monster', attribute: 'none', move: 1, attack: 3, defense: 2, intellect: 2, ability: { kind: 'card', item: 'curse-seal' } },
  { id: 'soot-hound', name: '그을음 사냥개', tier: 'monster', attribute: 'disk', move: 2, attack: 3, defense: 2, intellect: 1, ability: { kind: 'card', item: 'mutual-ruin' } },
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
