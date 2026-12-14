import { emptyReplays, emptySave, parseOngoing, parseReplays, parseSave, type ChronicleSave, type OngoingGame, type ReplaySave } from '../rules';

/** 내 연대기·등유 지갑을 이 기기(브라우저)에 저장 */
const KEY = 'dbr-chronicle';

export function loadSave(): ChronicleSave {
  try {
    return parseSave(localStorage.getItem(KEY));
  } catch {
    return emptySave();
  }
}

export function storeSave(save: ChronicleSave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // 저장 공간이 없거나 막힌 브라우저: 이번 판 기록만 잃음
  }
}

/** 판 기록 다시보기: 최근 몇 판의 처음 설정과 행동 목록 */
const REPLAY_KEY = 'dbr-replays';

export function loadReplays(): ReplaySave {
  try {
    return parseReplays(localStorage.getItem(REPLAY_KEY));
  } catch {
    return emptyReplays();
  }
}

export function storeReplays(save: ReplaySave): void {
  try {
    localStorage.setItem(REPLAY_KEY, JSON.stringify(save));
  } catch {
    // 저장 공간이 모자라면 다시보기만 못 함
  }
}

/** 하다 만 판 (한 판만). 창이 닫혀도 처음 화면에서 이어 하기 */
const ONGOING_KEY = 'dbr-ongoing';

export function loadOngoing(): OngoingGame | null {
  try {
    return parseOngoing(localStorage.getItem(ONGOING_KEY));
  } catch {
    return null;
  }
}

export function storeOngoing(g: OngoingGame | null): void {
  try {
    if (g) localStorage.setItem(ONGOING_KEY, JSON.stringify(g));
    else localStorage.removeItem(ONGOING_KEY);
  } catch {
    // 저장 공간이 없으면 이어 하기만 못 함
  }
}
