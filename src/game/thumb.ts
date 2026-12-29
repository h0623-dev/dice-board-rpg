// 굴리기 자리 [제안 2026-12-29]: 왼손으로 쥐는 사람은 굴리기 단추를 왼쪽 아래로. 이 기기에 저장, 처음에는 오른쪽. 자리 계산은 layout.ts의 thumbLayout
const KEY = 'dbr-thumb';

export function loadThumbLeft(): boolean {
  try {
    return localStorage.getItem(KEY) === 'left';
  } catch {
    return false;
  }
}

export function storeThumbLeft(left: boolean): void {
  try {
    localStorage.setItem(KEY, left ? 'left' : 'right');
  } catch {
    // 막힌 브라우저: 저장하지 못함
  }
}
