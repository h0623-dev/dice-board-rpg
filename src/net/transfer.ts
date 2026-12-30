// 기록을 다른 기기로 옮기기 [제안] (2026-12-16). 플랫폼과 무관한 순수 코드 (서버 server/src/worker.ts와 시험이 같이 씀).
// 계정이 없는 동안, 이 기기의 기록(연대기·등유·카드·다시보기·편성·설정)을 서버에 잠깐 맡기고 8자 코드를 받음.
// 새 기기에서 코드를 넣으면 받아 감. 24시간이 지나면 서버에서 지움.
import { parseSave } from '../rules';

/** 옮기는 기기 저장 칸. 기기 번호·하다 만 판·서버 주소·온라인 판 다시 들어가기는 기기마다 따로라 옮기지 않음 */
export const TRANSFER_KEYS = [
  'dbr-chronicle',
  'dbr-replays',
  'dbr-formations',
  'dbr-lobby',
  'dbr-mymaps',
  'dbr-friends',
  'dbr-tips',
  'dbr-speed',
  'dbr-battle-fast',
  'dbr-buzz',
  'dice-sfx',
] as const;

/** 코드 글자: 헷갈리는 0·O·1·I는 뺌 */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const TRANSFER_CODE = /^[A-HJ-NP-Z2-9]{8}$/;
/** 맡겨 두는 기간 */
export const TRANSFER_TTL = 24 * 3_600_000;
/** 서버에 동시에 맡겨 두는 개수 (넘으면 오래된 것부터 지움) */
export const TRANSFER_MAX = 300;
/** 맡기는 기록 크기 상한 (글자 수) */
export const TRANSFER_BYTES = 1_500_000;

export interface TransferData {
  version: 1;
  items: Record<string, string>;
}

export interface TransferSummary {
  name: string;
  games: number;
  wins: number;
  oil: number;
  cards: number;
}

/** 기기 저장소에서 옮길 것을 모음 */
export function packTransfer(get: (key: string) => string | null): TransferData {
  const items: Record<string, string> = {};
  for (const k of TRANSFER_KEYS) {
    const v = get(k);
    if (typeof v === 'string') items[k] = v;
  }
  return { version: 1, items };
}

/** 맡길·받은 기록 확인: 모양이 맞고, 아는 칸만 있고, 크기 안이고, 연대기가 있어야 함. 맞으면 기록, 아니면 까닭 */
export function checkTransfer(raw: unknown): TransferData | string {
  if (!raw || typeof raw !== 'object') return '기록 모양이 올바르지 않습니다';
  const v = raw as Partial<TransferData>;
  if (v.version !== 1 || !v.items || typeof v.items !== 'object' || Array.isArray(v.items)) return '기록 모양이 올바르지 않습니다';
  const allowed = new Set<string>(TRANSFER_KEYS);
  const items: Record<string, string> = {};
  let size = 0;
  for (const [k, x] of Object.entries(v.items)) {
    if (!allowed.has(k) || typeof x !== 'string') return '모르는 기록 칸이 섞여 있습니다';
    size += x.length;
    items[k] = x;
  }
  if (size > TRANSFER_BYTES) return '기록이 너무 큽니다';
  try {
    const save = JSON.parse(items['dbr-chronicle'] ?? 'null') as { version?: unknown } | null;
    if (!save || save.version !== 1) return '옮길 연대기 기록이 없습니다';
  } catch {
    return '옮길 연대기 기록이 없습니다';
  }
  return { version: 1, items };
}

/** 받기 전 보여 줄 요약: 이름·판 수·승리·등유·가진 카드 */
export function summarizeTransfer(data: TransferData): TransferSummary {
  const s = parseSave(data.items['dbr-chronicle'] ?? null);
  const cards = Object.values(s.cards ?? {}).reduce((a, n) => a + (typeof n === 'number' ? n : 0), 0);
  return { name: s.name, games: s.games, wins: s.wins, oil: s.oil, cards };
}

/** 새 기기에 덮어쓰기: 옮기는 칸 중 받은 기록에 없는 칸은 지움 (전 기기에서 안 쓴 설정은 기본값으로) */
export function applyTransfer(data: TransferData, set: (key: string, value: string) => void, remove: (key: string) => void): void {
  for (const k of TRANSFER_KEYS) {
    const v = data.items[k];
    if (typeof v === 'string') set(k, v);
    else remove(k);
  }
}

/** 입력한 코드 다듬기: 띄어쓰기·줄표를 빼고 대문자로 */
export function normalizeCode(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

/** 보여 줄 코드 모양: ABCD-EFGH */
export function showCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** 무작위 바이트로 코드 만들기 (서버가 crypto.getRandomValues로 넘김) */
export function codeFrom(bytes: Uint8Array): string {
  return Array.from(bytes.slice(0, 8), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export interface TransferIndexItem {
  code: string;
  at: number;
}

/** 목록 정리: 기간이 지난 것과 개수를 넘는 오래된 것을 지울 목록으로 */
export function pruneTransfers(index: readonly TransferIndexItem[], now: number, ttl = TRANSFER_TTL, max = TRANSFER_MAX): { keep: TransferIndexItem[]; drop: string[] } {
  const keep = index
    .filter((x) => now - x.at < ttl)
    .sort((a, b) => b.at - a.at)
    .slice(0, max);
  const kept = new Set(keep.map((x) => x.code));
  return { keep, drop: index.filter((x) => !kept.has(x.code)).map((x) => x.code) };
}

/** 저장된 목록 읽기 */
export function parseTransferIndex(v: unknown): TransferIndexItem[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is TransferIndexItem => !!x && typeof x.code === 'string' && TRANSFER_CODE.test(x.code) && typeof x.at === 'number');
}
