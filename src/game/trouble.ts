import { NEWS } from './news';

/**
 * 뜻밖의 오류 [제안 2026-12-31]: 게임이 멈출 만한 오류인지 가리고, 무슨 일이었는지 이 기기에만 적어 둠.
 * 밖으로 보내지 않음. 안내 화면은 RescueScene, 지켜보는 일은 rescue.ts.
 */
const KEY = 'dbr-trouble';
const KEEP = 3;

export interface Trouble {
  at: string;
  /** 오류가 난 화면 */
  scene: string;
  what: string;
  /** 어느 코드였는지 앞의 몇 줄 */
  where: string;
}

/** 인터넷이 끊기거나, 소리·전체 화면을 브라우저가 막은 것은 게임이 이미 따로 다룸 */
const HANDLED = /fetch|network|load failed|import|abort|play\(\)|user gesture|not allowed|ResizeObserver|Script error/i;

/** 우리 코드에서 난 뜻밖의 오류인지. origin은 게임이 열린 주소 */
export function isOurs(err: unknown, origin: string): err is Error {
  if (!(err instanceof Error) || (typeof DOMException !== 'undefined' && err instanceof DOMException)) return false;
  return !HANDLED.test(`${err.name} ${err.message}`) && (err.stack ?? '').includes(origin);
}

export function troubleOf(err: Error, scene: string, at: Date): Trouble {
  const where = (err.stack ?? '')
    .split('\n')
    .filter((l) => l.includes('http'))
    .slice(0, 3)
    // 주소는 빼고 파일 이름과 자리만
    .map((l) => l.trim().replace(/https?:\/\/\S*\//g, ''))
    .join(' ← ');
  return { at: at.toISOString().slice(0, 16), scene, what: `${err.name}: ${err.message}`.slice(0, 200), where: where.slice(0, 300) };
}

/** 만든 사람에게 보낼 글 */
export const troubleText = (t: Trouble): string => [`굴려라 기사단 오류 · ${t.at.replace('T', ' ')} (세계 표준시)`, `판: ${NEWS[0].id}`, `화면: ${t.scene}`, t.what, t.where].join('\n');

export function parseTroubles(raw: string | null): Trouble[] {
  try {
    const v = JSON.parse(raw ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((t): t is Trouble => !!t && (['at', 'scene', 'what', 'where'] as const).every((k) => typeof (t as Trouble)[k] === 'string')).slice(0, KEEP);
  } catch {
    return [];
  }
}

export function loadTroubles(): Trouble[] {
  try {
    return parseTroubles(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

export function noteTrouble(t: Trouble): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([t, ...loadTroubles()].slice(0, KEEP)));
  } catch {
    /* 막힌 브라우저 */
  }
}
