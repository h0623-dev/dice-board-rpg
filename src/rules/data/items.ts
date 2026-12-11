import type { Rng } from '../rng';
import type { ItemId } from '../types';

/**
 * 언제 쓰는 카드인가
 * - turn: 자기 턴에 1장
 * - pre-battle: 전투 주사위를 굴리기 전
 * - post-battle: 전투 결과를 본 뒤 (원작 심리전의 핵심)
 */
export type ItemTiming = 'turn' | 'pre-battle' | 'post-battle';

export interface ItemDef {
  id: ItemId;
  name: string;
  timing: ItemTiming;
  summary: string;
}

/** 아이템 카드 21종 [원작 효과, 이름 새로] */
export const ITEMS: readonly ItemDef[] = [
  { id: 'feather-leap', name: '강행군', timing: 'turn', summary: '1~12칸 원하는 만큼 전진' },
  { id: 'step-tune', name: '진형 정비', timing: 'turn', summary: '1~4칸 원하는 만큼 전진 또는 후진' },
  { id: 'gale-boots', name: '전령의 군화', timing: 'turn', summary: '3턴 동안 이동 주사위 +1' },
  { id: 'odd-brand', name: '홀수 저격', timing: 'post-battle', summary: '상대 최종값이 홀수면 상대의 마지막 주사위 제거' },
  { id: 'even-brand', name: '짝수 저격', timing: 'post-battle', summary: '상대 최종값이 짝수면 상대의 마지막 주사위 제거' },
  { id: 'deny', name: '방패벽', timing: 'post-battle', summary: '상대 최종값이 더 높으면 이번 전투 무효' },
  { id: 'swap', name: '진지 교대', timing: 'post-battle', summary: '양측 최종값 교환' },
  { id: 'mutual-ruin', name: '결사 돌격', timing: 'post-battle', summary: '상대와 함께 둘 다 출발점으로' },
  { id: 'charge-25', name: '등불 기름 +25', timing: 'turn', summary: '내 팀 게이지 +25%' },
  { id: 'charge-50', name: '등불 기름 +50', timing: 'turn', summary: '내 팀 게이지 +50%' },
  { id: 'disrupt-25', name: '연막 −25', timing: 'turn', summary: '나를 뺀 모두의 게이지 −25%' },
  { id: 'disrupt-50', name: '연막 −50', timing: 'turn', summary: '나를 뺀 모두의 게이지 −50%' },
  { id: 'mirror-spear', name: '노획한 창', timing: 'pre-battle', summary: '이번 전투에 상대 주사위 수의 절반(내림)만큼 내 주사위 추가' },
  { id: 'sage-ring', name: '참모의 지휘봉', timing: 'turn', summary: '게임 끝까지 솔로 공격·2인 방어·3인 지력 +1' },
  { id: 'collapse', name: '보급로 차단', timing: 'turn', summary: '2턴 동안 모든 체스맨의 지력 외 스탯 반감, 사용자만 3턴' },
  { id: 'truce-flag', name: '정전 나팔', timing: 'turn', summary: '5턴 동안 플레이어 팀과 전투하지 않음' },
  { id: 'curse-seal', name: '그림자 표식', timing: 'turn', summary: '서 있는 칸을 저주의 칸으로 바꿈' },
  { id: 'trap-bomb', name: '매설 화약', timing: 'turn', summary: '화약 매설, 멈춘 팀은 출발점으로' },
  { id: 'summon-a', name: '상급 소집령', timing: 'turn', summary: 'A급 그림자 군단 소환' },
  { id: 'summon-b', name: '중급 소집령', timing: 'turn', summary: 'B급(방어 3) 그림자 군단 소환' },
  { id: 'summon-c', name: '하급 소집령', timing: 'turn', summary: 'C급(방어 2) 그림자 군단 소환' },
];

export const ITEM_IDS: readonly ItemId[] = ITEMS.map((i) => i.id);

/** 손패 최대 5장, 시작 3장 [원작] */
export const MAX_HAND = 5;
export const START_HAND = 3;

/** 방 설정 '매너전'에서 빠지는 카드 [개선] */
export const MANNER_BANNED: readonly ItemId[] = ['disrupt-25', 'disrupt-50', 'collapse', 'trap-bomb', 'summon-a', 'summon-b', 'summon-c', 'curse-seal'];

export function item(id: ItemId): ItemDef {
  const def = ITEMS.find((i) => i.id === id);
  if (!def) throw new Error(`없는 아이템: ${id}`);
  return def;
}

/** 완전 랜덤 1장 [원작] */
export function drawItem(rng: Rng, pool: readonly ItemId[] = ITEM_IDS): ItemId {
  return rng.pick(pool);
}

export function dealStartingHand(rng: Rng, pool: readonly ItemId[] = ITEM_IDS): ItemId[] {
  return Array.from({ length: START_HAND }, () => drawItem(rng, pool));
}

/** 5장이면 받지 못함 [원작] */
export function addToHand(hand: readonly ItemId[], id: ItemId): { hand: ItemId[]; added: boolean } {
  if (hand.length >= MAX_HAND) return { hand: [...hand], added: false };
  return { hand: [...hand, id], added: true };
}
