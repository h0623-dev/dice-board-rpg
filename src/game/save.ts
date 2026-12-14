import { emptyReplays, emptySave, parseReplays, parseSave, type ChronicleSave, type ReplaySave } from '../rules';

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
