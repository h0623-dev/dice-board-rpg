import type { ChessmanDef, Member, Slot, Team } from './types';

export const MAX_TEAM_SIZE = 3;
export const MAX_DEPLOY = 4;

/** 팀 구성 규칙 검사 [원작] 1~3명, 2인은 공격+방어, 3인은 공격+방어+지력 */
export function validateTeam(team: Team): string[] {
  const errors: string[] = [];
  const n = team.members.length;
  if (n < 1 || n > MAX_TEAM_SIZE) errors.push('팀은 1~3명이어야 합니다');
  const slots = team.members.map((m) => m.slot);
  if (new Set(slots).size !== slots.length) errors.push('같은 자리에 두 명을 둘 수 없습니다');
  if (n === 2 && !(slots.includes('attack') && slots.includes('defense'))) {
    errors.push('2인 팀은 공격·방어 자리로 구성해야 합니다');
  }
  if (n === 3 && !(slots.includes('attack') && slots.includes('defense') && slots.includes('intellect'))) {
    errors.push('3인 팀은 공격·방어·지력 자리로 구성해야 합니다');
  }
  const ids = team.members.map((m) => m.chessman.id);
  if (new Set(ids).size !== ids.length) errors.push('같은 체스맨을 두 번 넣을 수 없습니다');
  return errors;
}

function memberAt(team: Team, slot: Slot): Member | undefined {
  return team.members.find((m) => m.slot === slot);
}

function only(team: Team): ChessmanDef {
  if (team.members.length === 0) throw new Error('빈 팀입니다');
  return team.members[0].chessman;
}

export function isSolo(team: Team): boolean {
  return team.members.length === 1;
}

/** 공격할 때 주사위를 굴리는 체스맨: 솔로는 그 자신, 아니면 공격 자리 */
export function attackUnit(team: Team): ChessmanDef {
  if (isSolo(team)) return only(team);
  const m = memberAt(team, 'attack');
  if (!m) throw new Error('공격 자리가 비었습니다');
  return m.chessman;
}

/** 방어할 때 주사위를 굴리는 체스맨: 솔로는 그 자신, 아니면 방어 자리 */
export function defenseUnit(team: Team): ChessmanDef {
  if (isSolo(team)) return only(team);
  const m = memberAt(team, 'defense');
  if (!m) throw new Error('방어 자리가 비었습니다');
  return m.chessman;
}

/** 지력 보조 체스맨: 3인 팀일 때만 [원작] */
export function intellectUnit(team: Team): ChessmanDef | null {
  if (team.members.length < 3) return null;
  return memberAt(team, 'intellect')?.chessman ?? null;
}

/**
 * 이동 주사위 [원작]
 * 전원이 이동 2면 4면체 2개, 한 명이라도 이동 1이면 팀 전체가 6면체 1개.
 */
export function baseMoveDice(team: Team): { count: number; sides: 4 | 6 } {
  if (team.members.length === 0) throw new Error('빈 팀입니다');
  const allTwo = team.members.every((m) => m.chessman.move === 2);
  return allTwo ? { count: 2, sides: 4 } : { count: 1, sides: 6 };
}

/**
 * 마력 시험 칸의 지정 눈 개수 [원작]
 * 솔로는 공격, 2인은 방어 자리의 방어, 3인은 지력 자리의 지력. 최대 4.
 */
export function manaTrialFaces(team: Team): number {
  const n = team.members.length;
  let value: number;
  if (n === 1) value = only(team).attack;
  else if (n === 2) value = defenseUnit(team).defense;
  else value = intellectUnit(team)?.intellect ?? 0;
  return Math.max(0, Math.min(4, value));
}
