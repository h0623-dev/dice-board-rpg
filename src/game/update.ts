/**
 * 새 버전 알림 [제안 2026-12-17]
 * 오래 켜 둔 탭이나 안드로이드 앱(뒤에 둔 채로 다시 여는 경우)은 새로 배포돼도 옛 코드를 계속 씀.
 * 가끔 첫 화면(index.html)을 저장본 없이 받아, 그 안의 코드 파일 이름(빌드 때 해시가 붙음)이 지금 것과 다르면 알림.
 * 배포판에서만 동작 (개발 서버는 이름에 해시가 없음).
 */
const CHECK_EVERY = 15 * 60 * 1000;
const FIRST_CHECK = 30 * 1000;

let ready = false;
const listeners = new Set<() => void>();

/** 첫 화면 글에서 게임 코드 파일 이름(assets/index-해시.js)을 찾음 */
export function scriptName(html: string): string | null {
  const m = /<script[^>]*\bsrc="([^"]*\/index-[^"/]+\.js)"/.exec(html);
  return m ? m[1].slice(m[1].lastIndexOf('/') + 1) : null;
}

function loadedName(): string | null {
  const el = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  return el ? scriptName(`<script src="${el.getAttribute('src') ?? ''}">`) : null;
}

export function updateReady(): boolean {
  return ready;
}

/** 새 버전을 찾으면 불림. 돌려준 함수로 그만 들음 */
export function onUpdateReady(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 지금 바로 새 버전이 있는지 봄 (서버에 붙지 못할 때: 옛 화면이라 그럴 수 있음). 배포판이 아니면 언제나 false */
export async function checkUpdateNow(): Promise<boolean> {
  if (import.meta.env.PROD) await check();
  return ready;
}

async function check(): Promise<void> {
  if (ready || !navigator.onLine) return;
  const mine = loadedName();
  if (!mine) return;
  try {
    const res = await fetch(`./?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const latest = scriptName(await res.text());
    if (latest && latest !== mine) {
      ready = true;
      listeners.forEach((fn) => fn());
    }
  } catch {
    // 인터넷이 끊겼으면 다음에
  }
}

export function startUpdateCheck(): void {
  if (!import.meta.env.PROD) return;
  setTimeout(() => void check(), FIRST_CHECK);
  setInterval(() => void check(), CHECK_EVERY);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void check());
}
