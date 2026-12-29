/** 지난 기록 잔상 켜기·끄기 [제안 2026-12-29]: 이 기기에 저장, 처음에는 켜져 있음 */
const KEY = 'dbr-ghost';

export function loadGhostOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

export function storeGhostOn(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // 막힌 브라우저: 이번 판만
  }
}

/** 잔상 머리 위 글. lead = 잔상이 나보다 몇 칸 앞인가 */
export function ghostLabel(lead: number, arrived: boolean): string {
  if (arrived) return '지난 기록 · 도착';
  return `지난 기록 · ${lead === 0 ? '나란히' : lead > 0 ? `${lead}칸 앞` : `${-lead}칸 뒤`}`;
}
