/** 속성. 대립: 검↔성배, 지팡이↔원반 [원작] */
export type Attribute = 'sword' | 'cup' | 'wand' | 'disk' | 'none';

export const ATTRIBUTE_NAMES: Record<Attribute, string> = {
  sword: '검',
  cup: '성배',
  wand: '지팡이',
  disk: '원반',
  none: '무',
};

export type Stat = 'move' | 'attack' | 'defense' | 'intellect';

/** 어빌리티 등급 [원작] A=전용 없는 영웅, B=스탯 합 7~8, C=스탯 합 5~6, D=기본형 */
export type Grade = 'A' | 'B' | 'C' | 'D';

export type UniqueAbilityId =
  | 'flash-leap' // 섬광 도약 (원작 순간이동)
  | 'star-wisdom' // 성좌의 지혜 (팀지력+)
  | 'unbreakable-wall' // 불괴의 성벽 (Block)
  | 'shatter-strike' // 파쇄 일격 (Destroy)
  | 'dimension-walk' // 차원 보행 (ExWarp)
  | 'shortcut' // 지름길 (FreeWarp)
  | 'black-iron' // 흑철의 위엄 (GS)
  | 'gatekeeper' // 문지기 (Keeper)
  | 'raider'; // 약탈자 (Raider)

/** 아이템 카드 21종 [원작 효과, 이름 새로] */
export type ItemId =
  | 'feather-leap' // 강행군 (날개)
  | 'step-tune' // 진형 정비 (4칸 전후진)
  | 'gale-boots' // 전령의 군화 (여신의 신발)
  | 'odd-brand' // 홀수 저격 (홀수 저주)
  | 'even-brand' // 짝수 저격 (짝수 저주)
  | 'deny' // 방패벽 (오리발)
  | 'swap' // 진지 교대 (체인지)
  | 'mutual-ruin' // 결사 돌격 (자폭)
  | 'charge-25' // 등불 기름 +25
  | 'charge-50' // 등불 기름 +50
  | 'disrupt-25' // 연막 −25
  | 'disrupt-50' // 연막 −50
  | 'mirror-spear' // 노획한 창 (발키리의 창)
  | 'sage-ring' // 참모의 지휘봉 (지혜의 반지)
  | 'collapse' // 보급로 차단 (아마게돈)
  | 'truce-flag' // 정전 나팔 (비둘기)
  | 'curse-seal' // 그림자 표식 (신의 저주)
  | 'trap-bomb' // 매설 화약 (왕폭탄)
  | 'summon-a' // 상급 소집령 (키퍼 A)
  | 'summon-b' // 중급 소집령 (키퍼 B)
  | 'summon-c'; // 하급 소집령 (키퍼 C)

export type AbilityRef =
  | { kind: 'general'; stat: Stat; grade: Grade }
  | { kind: 'unique'; id: UniqueAbilityId }
  | { kind: 'card'; item: ItemId };

export type Tier = 'basic' | 'normal' | 'hero' | 'monster';

export interface ChessmanDef {
  id: string;
  name: string;
  tier: Tier;
  attribute: Attribute;
  /** 이동 1 = 6면체 1개, 이동 2 = 4면체 2개 [원작] */
  move: 1 | 2;
  /** 공격할 때 굴리는 6면체 개수 */
  attack: number;
  /** 방어할 때 굴리는 6면체 개수 */
  defense: number;
  /** 3인 팀 지력 자리에서 최종값에 더하는 값 */
  intellect: number;
  ability: AbilityRef;
}

/** 팀 안의 자리 [원작] */
export type Slot = 'attack' | 'defense' | 'intellect';

export interface Member {
  chessman: ChessmanDef;
  slot: Slot;
}

/** 1~3명. 솔로는 자리와 상관없이 공격·방어를 모두 맡는다. */
export interface Team {
  members: Member[];
}

/** 전투에서 이동해 온 쪽이 공격, 칸에 있던 쪽이 방어 [원작] */
export type Side = 'attacker' | 'defender';
