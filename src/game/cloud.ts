// 계정(구글 로그인)과 기록 서버 저장 — 브라우저 쪽 [제안] (2026-12-16). 서버 쪽은 src/net/account.ts.
//
// - 로그인하면 이 기기의 기록 묶음(기록 옮기기와 같은 칸)을 계정에 올리고, 기록이 바뀔 때마다 몇 초 뒤 다시 올림.
// - 처음 화면을 열 때 서버 판 번호를 보고, 다른 기기에서 더 새 기록을 올렸으면 받아 옴.
// - 두 기기가 서로 모르게 바뀐 경우(엇갈림)에는 어느 쪽을 남길지 묻는다.
import { GOOGLE_CLIENT_ID, type CloudHead } from '../net/account';
import { applyTransfer, packTransfer, type TransferData } from '../net/transfer';
import { serverUrl } from './net';

const KEY = 'dbr-account';
const PUSH_DELAY = 4000;

interface AccountState {
  token: string;
  /** 이 기기 기록이 맞춰져 있는 서버 판 번호 */
  rev: number;
  /** 마지막으로 맞춘 뒤 이 기기에서 바뀐 것이 있음 */
  dirty: boolean;
  /** 올리려다 엇갈림을 만남 (처음 화면에서 물음) */
  conflict?: boolean;
}

function readState(): AccountState | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as AccountState | null;
    return v && typeof v.token === 'string' && typeof v.rev === 'number' ? v : null;
  } catch {
    return null;
  }
}

function writeState(v: AccountState | null): void {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {
    /* 막힌 브라우저 */
  }
}

/** 구글 클라이언트 아이디 (빌드 때 바꾼 값 > 코드의 값) */
export function googleClientId(): string {
  return ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '') || GOOGLE_CLIENT_ID;
}

/** 로그인 기능을 보여 줄지: 서버와 구글 클라이언트 아이디가 있어야 함 */
export function cloudAvailable(): boolean {
  return !!serverUrl() && !!googleClientId();
}

export function signedIn(): boolean {
  return !!readState();
}

export function cloudConflict(): boolean {
  return !!readState()?.conflict;
}

type Reply<T> = T | { error: string; relogin?: boolean };

async function call<T>(path: string, body: unknown): Promise<Reply<T>> {
  try {
    const res = await fetch(`${serverUrl().replace(/\/$/, '')}${path}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(body) });
    const v = (await res.json()) as Reply<T>;
    if (!res.ok && !(v as { error?: string }).error) return { error: '서버에서 받지 못했습니다' };
    return v;
  } catch {
    return { error: '서버에 닿지 않습니다' };
  }
}

function failed<T>(v: Reply<T>): v is { error: string; relogin?: boolean } {
  return !!v && typeof v === 'object' && 'error' in v && typeof (v as { error: unknown }).error === 'string';
}

/** 서버가 접속 표를 받지 않으면 이 기기에서는 로그아웃 상태로 */
function dropIfRelogin(v: { relogin?: boolean }): void {
  if (v.relogin) writeState(null);
}

const pack = (): TransferData => packTransfer((k) => localStorage.getItem(k));

/** 서버 기록으로 이 기기를 덮어씀 (소리·진동 같은 기억 값까지 새로 읽으려면 다시 열어야 함) */
function applyData(data: TransferData): void {
  applyTransfer(data, (k, v) => localStorage.setItem(k, v), (k) => localStorage.removeItem(k));
}

/** 이 기기에 기록이 있나 (판·카드·등유 중 하나라도) */
export function deviceHasRecord(): boolean {
  try {
    const s = JSON.parse(localStorage.getItem('dbr-chronicle') ?? 'null') as { games?: number; oil?: number; cards?: Record<string, number> } | null;
    return !!s && ((s.games ?? 0) > 0 || Object.keys(s.cards ?? {}).length > 0 || (s.oil ?? 0) > 0);
  } catch {
    return false;
  }
}

export type LoginOutcome =
  | { kind: 'uploaded' }
  | { kind: 'downloaded' }
  | { kind: 'choose'; head: CloudHead }
  | { kind: 'error'; message: string };

/** 구글 토큰으로 로그인. 서버 기록이 없으면 이 기기 기록을 올리고, 이 기기가 비었으면 서버 기록을 받고, 둘 다 있으면 고르게 함 */
export async function loginWithGoogle(idToken: string): Promise<LoginOutcome> {
  const v = await call<{ token: string; head: CloudHead }>('/account/login', { idToken });
  if (failed(v)) return { kind: 'error', message: v.error };
  writeState({ token: v.token, rev: 0, dirty: false });
  if (v.head.rev === 0) {
    const r = await push(true);
    return r === true ? { kind: 'uploaded' } : { kind: 'error', message: r };
  }
  if (!deviceHasRecord()) {
    const r = await useCloud();
    return r === true ? { kind: 'downloaded' } : { kind: 'error', message: r };
  }
  return { kind: 'choose', head: v.head };
}

/** 서버 기록을 받아 이 기기에 씀. 성공하면 true (그다음 다시 열어야 함) */
export async function useCloud(): Promise<true | string> {
  const st = readState();
  if (!st) return '로그인하지 않았어요';
  const v = await call<CloudHead & { data?: TransferData }>('/account/load', { token: st.token, rev: -1 });
  if (failed(v)) return dropIfRelogin(v), v.error;
  if (!v.data) return '서버에 기록이 없어요';
  applyData(v.data);
  writeState({ token: st.token, rev: v.rev, dirty: false });
  return true;
}

/** 이 기기 기록을 올림. force면 서버 기록이 더 새로워도 덮어씀. 성공하면 true */
export async function push(force = false): Promise<true | string> {
  const st = readState();
  if (!st) return '로그인하지 않았어요';
  const sent = edits;
  const v = await call<{ rev: number } | { conflict: CloudHead }>('/account/save', { token: st.token, data: pack(), rev: st.rev, force });
  if (failed(v)) return dropIfRelogin(v), v.error;
  if ('conflict' in v) {
    writeState({ ...st, conflict: true });
    return '다른 기기에서 먼저 올린 기록이 있어요';
  }
  // 올리는 사이에 또 바뀌었으면 dirty는 남겨 둠 (곧 다시 올림)
  if (readState()) writeState({ token: st.token, rev: v.rev, dirty: edits !== sent });
  return true;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** 이 창에서 기록이 바뀐 횟수 */
let edits = 0;

/** 기록이 바뀜 (save.ts의 store 함수들이 부름). 로그인했으면 몇 초 뒤 올림 */
export function markDirty(): void {
  const st = readState();
  if (!st) return;
  edits++;
  if (!st.dirty) writeState({ ...st, dirty: true });
  if (st.conflict) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void push().then((r) => {
      if (r === true && readState()?.dirty) markDirty();
    });
  }, PUSH_DELAY);
}

export type SyncOutcome = 'same' | 'pushed' | 'pulled' | 'conflict' | 'offline' | 'signed-out';

/**
 * 처음 화면에서 한 번: 서버 판 번호와 견줌.
 * 서버가 같으면 바뀐 것만 올리고, 서버가 더 새롭고 이 기기는 안 바뀌었으면 받아 옴('pulled' → 다시 열기).
 * 둘 다 바뀌었으면 'conflict' (물어봐야 함).
 */
export async function syncOnStart(): Promise<SyncOutcome> {
  const st = readState();
  if (!st || !cloudAvailable()) return 'signed-out';
  if (st.conflict) return 'conflict';
  const v = await call<CloudHead & { data?: TransferData }>('/account/load', { token: st.token, rev: st.rev });
  if (failed(v)) {
    dropIfRelogin(v);
    return v.relogin ? 'signed-out' : 'offline';
  }
  if (v.rev === st.rev) {
    if (!st.dirty) return 'same';
    return (await push()) === true ? 'pushed' : readState()?.conflict ? 'conflict' : 'offline';
  }
  if (st.dirty) {
    writeState({ ...st, conflict: true });
    return 'conflict';
  }
  if (!v.data) return 'same';
  applyData(v.data);
  writeState({ token: st.token, rev: v.rev, dirty: false });
  return 'pulled';
}

/** 엇갈림 풀기: 'cloud'면 서버 기록을 받고, 'device'면 이 기기 기록으로 덮어씀 */
export async function resolveConflict(keep: 'cloud' | 'device'): Promise<true | string> {
  const st = readState();
  if (!st) return '로그인하지 않았어요';
  writeState({ ...st, conflict: false });
  return keep === 'cloud' ? useCloud() : push(true);
}

/** 서버 기록 요약 (엇갈림을 물을 때 보여 줌) */
export async function cloudHead(): Promise<CloudHead | string> {
  const st = readState();
  if (!st) return '로그인하지 않았어요';
  const v = await call<CloudHead>('/account/load', { token: st.token, rev: Number.MAX_SAFE_INTEGER });
  return failed(v) ? v.error : { rev: v.rev, at: v.at, summary: v.summary };
}

/** 이 기기 로그아웃 (이 기기 기록은 그대로) */
export async function logout(): Promise<void> {
  const st = readState();
  writeState(null);
  if (st) await call('/account/logout', { token: st.token });
}

/** 계정의 서버 기록을 지우고 로그아웃 (이 기기 기록은 그대로) */
export async function deleteCloud(): Promise<true | string> {
  const st = readState();
  if (!st) return '로그인하지 않았어요';
  const v = await call<{ ok: true }>('/account/delete', { token: st.token });
  if (failed(v)) return v.error;
  writeState(null);
  return true;
}

// ─── 구글 로그인 단추 ───────────────────────────────

interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: string; auto_select?: boolean; use_fedcm_for_prompt?: boolean }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let gsi: Promise<GoogleId> | null = null;

/** 구글 로그인 스크립트 받기 (처음 한 번) */
export function loadGoogle(): Promise<GoogleId> {
  gsi ??= new Promise<GoogleId>((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve(window.google.accounts.id);
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('구글 로그인을 불러오지 못했어요')));
    s.onerror = () => reject(new Error('구글 로그인을 불러오지 못했어요 (인터넷 연결)'));
    document.head.appendChild(s);
  }).catch((e: unknown) => {
    gsi = null;
    throw e;
  });
  return gsi;
}

/** el 안에 구글 로그인 단추를 그림. 누르고 고르면 onToken(구글 ID 토큰) */
export async function renderGoogleButton(el: HTMLElement, width: number, onToken: (idToken: string) => void): Promise<void> {
  const id = await loadGoogle();
  id.initialize({ client_id: googleClientId(), callback: (r) => r.credential && onToken(r.credential), ux_mode: 'popup', auto_select: false });
  id.renderButton(el, { type: 'standard', theme: 'filled_black', size: 'large', text: 'signin_with', shape: 'pill', locale: 'ko', width });
}
