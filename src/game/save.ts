import { emptySave, parseSave, type ChronicleSave } from '../rules';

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
