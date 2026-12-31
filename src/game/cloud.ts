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
  /** 계정 기록과 마지막으로 맞춘 때 (서버 시각) */
  savedAt?: number;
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

async function call<T>(path: string, body: unknown, keepalive = false): Promise<Reply<T>> {
  try {
    const text = JSON.stringify(body);
    // 창을 닫는 중에도 보내기 (브라우저가 64KB까지만 허용)
    const res = await fetch(`${serverUrl().replace(/\/$/, '')}${path}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: text, keepalive: keepalive && text.length < 60_000 });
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
export async function loginWithGoogle(accessToken: string): Promise<LoginOutcome> {
  return settle(await call<{ token: string; head: CloudHead }>('/account/login', { accessToken }));
}

/** 브라우저가 앱 대신 로그인: 앱만 접속 표로 바꿀 수 있는 코드 (appLogin.ts) */
export async function appLoginCode(accessToken: string, challenge: string): Promise<{ code: string } | { error: string }> {
  return call<{ code: string }>('/account/login', { accessToken, app: challenge });
}

/** 앱: 브라우저에서 받아 온 코드로 로그인 마치기 */
export async function claimAppLogin(code: string, secret: string): Promise<LoginOutcome> {
  return settle(await call<{ token: string; head: CloudHead }>('/account/claim', { code, secret }));
}

async function settle(v: Reply<{ token: string; head: CloudHead }>): Promise<LoginOutcome> {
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
  writeState({ token: st.token, rev: v.rev, dirty: false, savedAt: v.at });
  return true;
}

/** 이 기기 기록을 올림. force면 서버 기록이 더 새로워도 덮어씀. 성공하면 true */
export async function push(force = false, keepalive = false): Promise<true | string> {
  const st = readState();
  if (!st) return '로그인하지 않았어요';
  const sent = edits;
  pushing = true;
  const v = await call<{ rev: number; at: number } | { conflict: CloudHead }>('/account/save', { token: st.token, data: pack(), rev: st.rev, force }, keepalive);
  pushing = false;
  if (failed(v)) {
    dropIfRelogin(v);
    lastError = v.error;
    return v.error;
  }
  if ('conflict' in v) {
    writeState({ ...st, conflict: true });
    lastError = '다른 기기에서 먼저 올린 기록이 있어요';
    return lastError;
  }
  lastError = '';
  failures = 0;
  // 올리는 사이에 또 바뀌었으면 dirty는 남겨 둠 (곧 다시 올림)
  if (readState()) writeState({ token: st.token, rev: v.rev, dirty: edits !== sent, savedAt: v.at });
  return true;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** 이 창에서 기록이 바뀐 횟수 */
let edits = 0;
/** 지금 올리는 중 */
let pushing = false;
/** 마지막으로 올리다 실패한 까닭 (성공하면 빈 글) */
let lastError = '';
/** 잇달아 실패한 횟수 (다시 시도 간격을 늘림) */
let failures = 0;

/** delay 뒤에 올림. 실패하면 30초·1분·2분…(최대 5분) 뒤 다시 */
function schedule(delay: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void push().then((r) => {
      const st = readState();
      if (!st || st.conflict) return;
      if (r === true) {
        if (st.dirty) schedule(PUSH_DELAY);
        return;
      }
      failures++;
      schedule(Math.min(300_000, 30_000 * 2 ** (failures - 1)));
    });
  }, delay);
}

/** 기록이 바뀜 (save.ts의 store 함수들이 부름). 로그인했으면 몇 초 뒤 올림 */
export function markDirty(): void {
  const st = readState();
  if (!st) return;
  edits++;
  if (!st.dirty) writeState({ ...st, dirty: true });
  if (st.conflict) return;
  schedule(PUSH_DELAY);
}

/** 지금 바로 올리기 (설정 「지금 저장」) */
export async function saveNow(): Promise<true | string> {
  if (timer) clearTimeout(timer);
  timer = null;
  const r = await push();
  if (r !== true && readState() && !readState()?.conflict) schedule(30_000);
  return r;
}

export interface CloudStatus {
  /** 'saved' 맞춰져 있음, 'waiting' 곧 올림, 'saving' 올리는 중, 'failed' 실패해서 다시 시도 예정, 'conflict' 엇갈림 */
  kind: 'saved' | 'waiting' | 'saving' | 'failed' | 'conflict';
  savedAt: number;
  error: string;
}

/** 설정 화면에 보여 줄 계정 저장 상태 */
export function cloudStatus(): CloudStatus | null {
  const st = readState();
  if (!st) return null;
  const kind = st.conflict ? 'conflict' : pushing ? 'saving' : lastError && st.dirty ? 'failed' : st.dirty ? 'waiting' : 'saved';
  return { kind, savedAt: st.savedAt ?? 0, error: lastError };
}

// 인터넷이 돌아오면 바로, 창을 숨기거나 닫으면 기다리지 않고 올림
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    const st = readState();
    if (st?.dirty && !st.conflict) schedule(500);
  });
  document.addEventListener('visibilitychange', () => {
    const st = readState();
    if (document.visibilityState !== 'hidden' || !st?.dirty || st.conflict || pushing) return;
    if (timer) clearTimeout(timer);
    timer = null;
    void push(false, true);
  });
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
    if (v.at && v.at !== st.savedAt) writeState({ ...st, savedAt: v.at });
    if (!st.dirty) return 'same';
    return (await push()) === true ? 'pushed' : readState()?.conflict ? 'conflict' : 'offline';
  }
  if (st.dirty) {
    writeState({ ...st, conflict: true });
    return 'conflict';
  }
  if (!v.data) return 'same';
  applyData(v.data);
  writeState({ token: st.token, rev: v.rev, dirty: false, savedAt: v.at });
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

// ─── 구글 로그인 창 ────────────────────────────────
// 단추는 게임 화면에 그림. 구글은 직접 그린 단추에는 접근 토큰 방식(oauth2)을 쓰게 함.

interface TokenClient {
  requestAccessToken(): void;
}

interface GoogleOAuth {
  initTokenClient(o: {
    client_id: string;
    scope: string;
    callback: (r: { access_token?: string; error?: string }) => void;
    error_callback?: (e: { type?: string }) => void;
  }): TokenClient;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth } };
  }
}

let gsi: Promise<void> | null = null;
let client: TokenClient | null = null;
let onLogin: ((r: { token: string } | { error: string }) => void) | null = null;

const LOGIN_ERROR: Record<string, string> = {
  popup_failed_to_open: '로그인 창이 막혔어요. 브라우저에서 새 창 열기를 허용해 주세요',
  popup_closed: '로그인 창을 닫았어요',
  access_denied: '로그인을 허락하지 않았어요',
};

/** 구글 로그인 준비 (처음 한 번 스크립트를 받음). 단추를 누르기 전에 미리 불러 둠 */
export function prepareGoogle(): Promise<void> {
  gsi ??= new Promise<void>((resolve, reject) => {
    const ready = () => {
      const oauth = window.google?.accounts?.oauth2;
      if (!oauth) return reject(new Error('구글 로그인을 불러오지 못했어요'));
      const fail = (type?: string) => onLogin?.({ error: LOGIN_ERROR[type ?? ''] ?? '구글 로그인을 마치지 못했어요' });
      client = oauth.initTokenClient({
        client_id: googleClientId(),
        scope: 'openid',
        callback: (r) => (r.access_token ? onLogin?.({ token: r.access_token }) : fail(r.error)),
        error_callback: (e) => fail(e.type),
      });
      resolve();
    };
    if (window.google?.accounts?.oauth2) return ready();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client?hl=ko';
    s.async = true;
    s.onload = ready;
    s.onerror = () => reject(new Error('구글 로그인을 불러오지 못했어요 (인터넷 연결)'));
    document.head.appendChild(s);
  }).catch((e: unknown) => {
    gsi = null;
    throw e;
  });
  return gsi;
}

/** 구글 로그인 창 열기. 손을 떼는 순간 바로 불러야 브라우저가 새 창을 막지 않음. 아직 준비 전이면 false */
export function openGoogleLogin(done: (r: { token: string } | { error: string }) => void): boolean {
  if (!client) return false;
  onLogin = done;
  client.requestAccessToken();
  return true;
}
