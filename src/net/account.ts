// 계정(구글 로그인)과 기록 서버 저장 [제안] (2026-12-16). 플랫폼과 무관한 순수 코드 (서버 server/src/worker.ts와 시험이 같이 씀).
//
// 흐름: 게임 화면에 그린 로그인 단추 → 구글 로그인 창 → 접근 토큰 → 서버가 구글에 물어 이 게임에 준 토큰인지·기한 확인
// (구글이 그려 주는 HTML 단추만 ID 토큰을 줌. 예전 판을 띄워 둔 기기를 위해 ID 토큰 확인도 남김)
// → 구글 계정 번호(sub)의 해시로 계정 객체를 찾아 접속 표(session)를 줌. 이름·이메일은 저장하지 않음.
// 기록은 「기록 옮기기」와 같은 묶음(TransferData)으로 계정마다 한 벌. 판(rev) 번호로 두 기기가 엇갈린 것을 알아챔.
import { checkTransfer, summarizeTransfer, type TransferData, type TransferSummary } from './transfer';

/**
 * 구글 클라우드 「OAuth 클라이언트 아이디」 (웹 애플리케이션). 비밀 값이 아니라 공개 값.
 * 비어 있으면 로그인 단추를 숨김. 빌드 때 VITE_GOOGLE_CLIENT_ID로 바꿀 수 있음.
 */
export const GOOGLE_CLIENT_ID = '869616881691-6d706fglp45s7jq90a07g596pn3pure6.apps.googleusercontent.com';

export const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
/** 구글 공개 열쇠 주소 */
export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
/** 접근 토큰이 누구에게·어느 앱에 준 것인지 묻는 주소, 계정 번호를 묻는 주소 */
export const GOOGLE_TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
export const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
/** 접속 표 기한 */
export const SESSION_TTL = 90 * 86_400_000;
/** 앱 로그인 코드가 살아 있는 시간 */
export const APP_CODE_TTL = 5 * 60_000;
/** 한 계정에 동시에 살아 있는 접속 표 수 (기기 수) */
export const SESSION_MAX = 10;

export interface GoogleKey {
  kid: string;
  n: string;
  e: string;
  kty?: string;
  alg?: string;
}

function b64urlBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlJson(s: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(new TextDecoder().decode(b64urlBytes(s))) as unknown;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * 구글 ID 토큰 확인. 맞으면 계정 번호(sub), 아니면 까닭 글.
 * now는 초 단위. 시계가 조금 어긋나도 되게 5분 여유.
 */
export async function verifyGoogleIdToken(token: string, keys: readonly GoogleKey[], clientId: string, now: number): Promise<{ sub: string } | string> {
  if (!clientId) return '이 서버에는 구글 로그인이 켜져 있지 않습니다';
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || token.length > 8000) return '로그인 토큰 모양이 틀렸습니다';
  const head = b64urlJson(parts[0]);
  const body = b64urlJson(parts[1]);
  if (!head || !body) return '로그인 토큰 모양이 틀렸습니다';
  if (head.alg !== 'RS256') return '로그인 토큰 서명 방식이 틀렸습니다';
  const key = keys.find((k) => k.kid === head.kid);
  if (!key) return '로그인 토큰 열쇠를 찾지 못했습니다';
  let ok = false;
  try {
    const pub = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: key.n, e: key.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pub, b64urlBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  } catch {
    ok = false;
  }
  if (!ok) return '로그인 토큰 서명이 맞지 않습니다';
  if (typeof body.iss !== 'string' || !GOOGLE_ISSUERS.includes(body.iss)) return '구글이 준 토큰이 아닙니다';
  if (body.aud !== clientId) return '이 게임에 준 토큰이 아닙니다';
  if (typeof body.exp !== 'number' || body.exp + 300 < now) return '로그인 토큰 기한이 지났습니다';
  if (typeof body.iat === 'number' && body.iat - 300 > now) return '로그인 토큰 시각이 이상합니다';
  if (typeof body.sub !== 'string' || !SUB.test(body.sub)) return '계정 번호가 없습니다';
  return { sub: body.sub };
}

const SUB = /^[0-9A-Za-z_-]{1,255}$/;

/**
 * 구글 접근 토큰 확인. 맞으면 계정 번호(sub), 아니면 까닭 글. 구글에 닿지 못하면 던짐.
 * 다른 앱에 준 토큰을 가져와 남의 계정에 들어오지 못하게 대상(aud)이 이 게임인지 꼭 봄.
 */
export async function verifyGoogleAccessToken(token: string, clientId: string, now: number, get: (url: string, init?: RequestInit) => Promise<Response>): Promise<{ sub: string } | string> {
  if (!clientId) return '이 서버에는 구글 로그인이 켜져 있지 않습니다';
  if (!/^[\w.~+/=-]{10,4096}$/.test(token)) return '로그인 토큰 모양이 틀렸습니다';
  const res = await get(`${GOOGLE_TOKENINFO_URL}?access_token=${encodeURIComponent(token)}`);
  if (res.status >= 500) throw new Error('구글 응답 없음');
  if (!res.ok) return '구글이 인정하지 않은 토큰입니다';
  const info = (await res.json()) as Record<string, unknown>;
  if (info.aud !== clientId) return '이 게임에 준 토큰이 아닙니다';
  if (!(Number(info.exp) > now)) return '로그인 토큰 기한이 지났습니다';
  let sub = info.sub;
  if (typeof sub !== 'string') {
    const me = await get(GOOGLE_USERINFO_URL, { headers: { authorization: `Bearer ${token}` } });
    if (me.ok) sub = ((await me.json()) as Record<string, unknown>).sub;
  }
  return typeof sub === 'string' && SUB.test(sub) ? { sub } : '계정 번호가 없습니다';
}

/** 계정 객체 이름: 구글 계정 번호의 SHA-256 앞 32자 (계정 번호를 그대로 쓰지 않음) */
export async function accountKey(sub: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`dbr-google:${sub}`)));
  return Array.from(d.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const ACCOUNT_KEY = /^[0-9a-f]{32}$/;
export const SESSION_SECRET = /^[A-Za-z0-9]{32}$/;

/** 접속 표 = 계정 이름.비밀 */
export function splitSession(token: unknown): { key: string; secret: string } | null {
  if (typeof token !== 'string') return null;
  const [key, secret, extra] = token.split('.');
  if (extra !== undefined || !ACCOUNT_KEY.test(key ?? '') || !SESSION_SECRET.test(secret ?? '')) return null;
  return { key, secret };
}

// ─── 계정 객체 (서버가 계정마다 하나) ─────────────────────

export interface AccountStore {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string | string[]): Promise<unknown>;
}

interface Session {
  secret: string;
  at: number;
}

interface Stored {
  rev: number;
  at: number;
  data: TransferData;
}

export interface CloudHead {
  /** 서버 기록 판 번호 (0 = 아직 없음) */
  rev: number;
  /** 마지막으로 올린 때 */
  at: number;
  summary: TransferSummary | null;
}

export type SaveResult = { rev: number; at: number } | { conflict: CloudHead };

/** 앱 로그인: 앱이 기기에 둔 비밀 글자의 해시 (주소에는 이것만 실림) */
export async function appChallenge(secret: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class AccountCore {
  constructor(
    private store: AccountStore,
    private now: () => number,
    private random: () => string,
  ) {}

  private async sessions(): Promise<Session[]> {
    const v = await this.store.get<Session[]>('sessions');
    const now = this.now();
    return Array.isArray(v) ? v.filter((s) => s && typeof s.secret === 'string' && now - s.at < SESSION_TTL) : [];
  }

  private async head(): Promise<CloudHead> {
    const s = await this.store.get<Stored>('save');
    return s ? { rev: s.rev, at: s.at, summary: summarizeTransfer(s.data) } : { rev: 0, at: 0, summary: null };
  }

  /** 접속 표 확인 (쓸 때마다 기한을 늘림) */
  async check(secret: string): Promise<boolean> {
    const list = await this.sessions();
    const me = list.find((s) => s.secret === secret);
    if (!me) return false;
    me.at = this.now();
    await this.store.put('sessions', list);
    return true;
  }

  /** 로그인 (서버가 구글 토큰을 확인한 뒤): 새 접속 표 비밀과 서버 기록 요약 */
  async login(): Promise<{ secret: string; head: CloudHead }> {
    const secret = this.random();
    const list = [{ secret, at: this.now() }, ...(await this.sessions())].slice(0, SESSION_MAX);
    await this.store.put('sessions', list);
    return { secret, head: await this.head() };
  }

  /** 앱 로그인 [제안 2026-12-31]: 브라우저에서 로그인한 사람에게 해시에 묶인 한 번용 코드를 줌 (새로 하면 앞의 것은 못 씀) */
  async appCode(challenge: string): Promise<string> {
    const code = this.random();
    await this.store.put('app-code', { code, challenge, until: this.now() + APP_CODE_TTL });
    return code;
  }

  /** 앱 로그인: 코드와 비밀 글자가 맞으면 접속 표. 맞든 틀리든 코드는 한 번만 */
  async claim(code: string, secret: string): Promise<{ secret: string; head: CloudHead } | null> {
    const v = await this.store.get<{ code: string; challenge: string; until: number }>('app-code');
    if (!v || v.code !== code) return null;
    await this.store.delete(['app-code']);
    if (this.now() > v.until || (await appChallenge(secret)) !== v.challenge) return null;
    return this.login();
  }

  /** 서버 기록 받기. 내 판 번호와 같으면 묶음은 빼고 요약만 */
  async load(haveRev: number): Promise<CloudHead & { data?: TransferData }> {
    const s = await this.store.get<Stored>('save');
    if (!s) return { rev: 0, at: 0, summary: null };
    const head = { rev: s.rev, at: s.at, summary: summarizeTransfer(s.data) };
    return s.rev === haveRev ? head : { ...head, data: s.data };
  }

  /** 기록 올리기. baseRev가 서버 판 번호와 다르면(다른 기기에서 먼저 올림) 덮어쓰지 않고 알림. force면 덮어씀 */
  async save(raw: unknown, baseRev: number, force = false): Promise<SaveResult | string> {
    const data = checkTransfer(raw);
    if (typeof data === 'string') return data;
    const cur = await this.store.get<Stored>('save');
    const rev = cur?.rev ?? 0;
    if (!force && baseRev !== rev) return { conflict: await this.head() };
    const next = { rev: rev + 1, at: this.now(), data };
    await this.store.put('save', next);
    return { rev: next.rev, at: next.at };
  }

  /** 이 기기 로그아웃 */
  async logout(secret: string): Promise<void> {
    await this.store.put('sessions', (await this.sessions()).filter((s) => s.secret !== secret));
  }

  /** 계정 기록 모두 지우기 (서버 기록과 모든 기기의 접속 표) */
  async remove(): Promise<void> {
    await this.store.delete(['save', 'sessions', 'app-code']);
  }
}
