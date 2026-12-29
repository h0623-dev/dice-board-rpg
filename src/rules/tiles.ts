import type { Rng } from './rng';
import type { Attribute } from './types';

/** 발판 25종 [원작 효과, 이름 새로] */
export type TileKind =
  | 'start' // 출발 (맵당 1개)
  | 'goal' // 도착 (여러 개 가능)
  | 'empty' // 빈 칸 (None)
  | 'deco' // 장식 칸 (Practice)
  | 'dash3' // 질주 +3
  | 'dash4' // 질주 +4
  | 'jail' // 감옥
  | 'mystery' // 수수께끼 (물음표)
  | 'whim' // 변덕 (조커)
  | 'chest' // 보물상자
  | 'attr-sword'
  | 'attr-cup'
  | 'attr-wand'
  | 'attr-disk'
  | 'arena' // 결투장 (아레나)
  | 'mana-spring' // 마력샘 (어빌리티 25%)
  | 'mana-trial' // 마력 시험 (어빌리티 100%)
  | 'gate-green' // 관문 초록 (양방향)
  | 'gate-yellow' // 관문 황색 (양방향)
  | 'gate-blue' // 관문 파랑 (한 방향)
  | 'curse' // 저주의 칸 (신의 저주)
  | 'blessing' // 축복의 칸 (신의 축복)
  | 'luck' // 행운 (클로버)
  | 'misfortune' // 불운 (스페이드)
  | 'crossroads'; // 생사의 갈림길 (DOA)

export const TILE_NAMES: Record<TileKind, string> = {
  start: '출발',
  goal: '첫 등불 탑', // 도착 칸 (테마 A안 이름)
  empty: '빈 칸',
  deco: '장식 칸',
  dash3: '질주 +3',
  dash4: '질주 +4',
  jail: '감옥',
  mystery: '수수께끼',
  whim: '변덕',
  chest: '보물상자',
  'attr-sword': '검의 칸',
  'attr-cup': '성배의 칸',
  'attr-wand': '지팡이의 칸',
  'attr-disk': '원반의 칸',
  arena: '결투장',
  'mana-spring': '마력샘',
  'mana-trial': '마력 시험',
  'gate-green': '초록 관문',
  'gate-yellow': '황색 관문',
  'gate-blue': '파랑 관문',
  curse: '저주의 칸',
  blessing: '축복의 칸',
  luck: '행운',
  misfortune: '불운',
  crossroads: '생사의 갈림길',
};

export const TILE_KINDS = Object.keys(TILE_NAMES) as TileKind[];

/** 속성 칸을 밟으면 맵 전체 속성이 바뀜. 무속성으로는 돌아가지 않음 [원작] */
export function tileAttribute(kind: TileKind): Exclude<Attribute, 'none'> | null {
  switch (kind) {
    case 'attr-sword':
      return 'sword';
    case 'attr-cup':
      return 'cup';
    case 'attr-wand':
      return 'wand';
    case 'attr-disk':
      return 'disk';
    default:
      return null;
  }
}

/** 질주 칸 전진 수. 일반 이동으로 계산되어 게이지도 참 [원작] */
export function dashSteps(kind: TileKind): number {
  return kind === 'dash3' ? 3 : kind === 'dash4' ? 4 : 0;
}

/** 감옥 [원작] 3턴 이동 불가, 판정 주사위 2개가 같은 눈이면 탈출 후 바로 이동 */
export const JAIL_TURNS = 3;

export function rollJailEscape(rng: Rng): { dice: [number, number]; escaped: boolean } {
  const a = rng.die(6);
  const b = rng.die(6);
  return { dice: [a, b], escaped: a === b };
}

export type CrossroadsEffect = { kind: 'none' } | { kind: 'back'; steps: number } | { kind: 'start' };

/** 생사의 갈림길 판정 [원작] 차이 1 → 3칸, 2 → 6칸 후진, 3 이상 → 출발점. 차이 0은 무사 [제안] */
export function crossroadsEffect(diff: number): CrossroadsEffect {
  if (diff >= 3) return { kind: 'start' };
  if (diff === 2) return { kind: 'back', steps: 6 };
  if (diff === 1) return { kind: 'back', steps: 3 };
  return { kind: 'none' };
}

/** 두 주사위가 같아 아무 일도 없을 확률 */
export const CROSSROADS_SAFE = [1, 2, 3, 4, 5, 6].reduce((a, first) => a + 1 / first, 0) / 6;

/** [원작] 주사위 2개, 두 번째는 첫 번째를 넘지 않음 */
export function rollCrossroads(rng: Rng): { dice: [number, number]; diff: number; effect: CrossroadsEffect } {
  const first = rng.die(6);
  const second = rng.int(1, first);
  const diff = first - second;
  return { dice: [first, second], diff, effect: crossroadsEffect(diff) };
}

/**
 * 마력 시험 [원작] 판정 주사위가 지정 눈 중 하나면 게이지 100%.
 * 지정 눈 개수는 team.manaTrialFaces(). [제안] 지정 눈은 1부터 차례로.
 */
export function rollManaTrial(rng: Rng, faces: number): { roll: number; success: boolean } {
  const roll = rng.die(6);
  return { roll, success: roll <= faces };
}

/** 마력샘 충전량 [원작] */
export const MANA_SPRING_GAUGE = 25;

/** 수수께끼·변덕 칸이 될 수 있는 효과 [제안] */
export const MYSTERY_POOL: readonly TileKind[] = ['empty', 'dash3', 'dash4', 'jail', 'chest', 'mana-spring', 'curse', 'blessing', 'luck', 'misfortune', 'crossroads'];

export function rollMystery(rng: Rng): TileKind {
  return rng.pick(MYSTERY_POOL);
}
