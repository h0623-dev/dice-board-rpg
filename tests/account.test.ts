import { describe, expect, it } from 'vitest';
import { APP_CODE_TTL, AccountCore, SESSION_MAX, SESSION_TTL, accountKey, appChallenge, splitSession, verifyGoogleAccessToken, verifyGoogleIdToken, type AccountStore, type GoogleKey } from '../src/net/account';
import { emptySave } from '../src/rules';

const CLIENT = 'test-client.apps.googleusercontent.com';

function b64url(bytes: Uint8Array | string): string {
  const b = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let bin = '';
  for (const x of b) bin += String.fromCharCode(x);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function keyPair(kid: string): Promise<{ priv: CryptoKey; pub: GoogleKey }> {
  const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', k.publicKey);
  return { priv: k.privateKey, pub: { kid, n: jwk.n!, e: jwk.e!, kty: 'RSA', alg: 'RS256' } };
}

async function sign(priv: CryptoKey, kid: string, body: Record<string, unknown>, alg = 'RS256'): Promise<string> {
  const head = b64url(JSON.stringify({ alg, kid, typ: 'JWT' }));
  const payload = b64url(JSON.stringify(body));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', priv, new TextEncoder().encode(`${head}.${payload}`)));
  return `${head}.${payload}.${b64url(sig)}`;
}

const NOW = 1_800_000_000;
const good = { iss: 'https://accounts.google.com', aud: CLIENT, sub: '1098765432101234567', exp: NOW + 3600, iat: NOW - 10 };

describe('구글 로그인 토큰 확인', () => {
  it('구글 열쇠로 서명된 이 게임의 토큰이면 계정 번호, 아니면 까닭', async () => {
    const a = await keyPair('k1');
    const other = await keyPair('k2');
    const keys = [a.pub];
    expect(await verifyGoogleIdToken(await sign(a.priv, 'k1', good), keys, CLIENT, NOW)).toEqual({ sub: good.sub });
    expect(await verifyGoogleIdToken(await sign(a.priv, 'k1', { ...good, iss: 'accounts.google.com' }), keys, CLIENT, NOW)).toEqual({ sub: good.sub });
    // 다른 열쇠로 서명했는데 kid만 맞춤
    expect(await verifyGoogleIdToken(await sign(other.priv, 'k1', good), keys, CLIENT, NOW)).toContain('서명');
    expect(await verifyGoogleIdToken(await sign(other.priv, 'k2', good), keys, CLIENT, NOW)).toContain('열쇠');
    expect(await verifyGoogleIdToken(await sign(a.priv, 'k1', { ...good, aud: 'someone-else' }), keys, CLIENT, NOW)).toContain('이 게임');
    expect(await verifyGoogleIdToken(await sign(a.priv, 'k1', { ...good, iss: 'https://evil.example' }), keys, CLIENT, NOW)).toContain('구글');
    expect(await verifyGoogleIdToken(await sign(a.priv, 'k1', { ...good, exp: NOW - 600 }), keys, CLIENT, NOW)).toContain('기한');
    expect(await verifyGoogleIdToken(await sign(a.priv, 'k1', { ...good, sub: undefined }), keys, CLIENT, NOW)).toContain('계정 번호');
    expect(await verifyGoogleIdToken(await sign(a.priv, 'k1', good, 'none'), keys, CLIENT, NOW)).toContain('방식');
    expect(await verifyGoogleIdToken('a.b', keys, CLIENT, NOW)).toContain('모양');
    expect(await verifyGoogleIdToken(await sign(a.priv, 'k1', good), keys, '', NOW)).toContain('켜져');
    // 몸통을 바꿔치기하면 서명이 맞지 않음
    const t = (await sign(a.priv, 'k1', good)).split('.');
    t[1] = b64url(JSON.stringify({ ...good, sub: '42' }));
    expect(await verifyGoogleIdToken(t.join('.'), keys, CLIENT, NOW)).toContain('서명');
  });

  it('계정 이름은 계정 번호의 해시, 접속 표는 이름.비밀', async () => {
    const k = await accountKey('123');
    expect(k).toMatch(/^[0-9a-f]{32}$/);
    expect(await accountKey('123')).toBe(k);
    expect(await accountKey('124')).not.toBe(k);
    const secret = 'A'.repeat(32);
    expect(splitSession(`${k}.${secret}`)).toEqual({ key: k, secret });
    expect(splitSession(`${k}.${secret}.x`)).toBeNull();
    expect(splitSession(`../x.${secret}`)).toBeNull();
    expect(splitSession(42)).toBeNull();
  });
});

function memStore(): AccountStore & { map: Map<string, unknown> } {
  const map = new Map<string, unknown>();
  return {
    map,
    get: async <T,>(k: string) => structuredClone(map.get(k)) as T | undefined,
    put: async (k, v) => void map.set(k, structuredClone(v)),
    delete: async (k) => {
      for (const x of Array.isArray(k) ? k : [k]) map.delete(x);
    },
  };
}

const data = (games: number) => ({ version: 1 as const, items: { 'dbr-chronicle': JSON.stringify({ ...emptySave(), name: '기사', games, oil: games * 10 }) } });

describe('계정 기록 서버 저장', () => {
  it('로그인 → 올리기 → 다른 기기 로그인 → 받기, 판 번호가 엇갈리면 덮어쓰지 않음', async () => {
    let now = 1_000;
    let n = 0;
    const core = new AccountCore(memStore(), () => now, () => `s${n++}`.padEnd(32, 'x'));
    const a = await core.login();
    expect(a.head).toEqual({ rev: 0, at: 0, summary: null });
    expect(await core.check(a.secret)).toBe(true);
    expect(await core.check('없는표'.padEnd(32, 'y'))).toBe(false);

    expect(await core.save(data(3), 0)).toEqual({ rev: 1, at: 1_000 });
    const b = await core.login();
    expect(b.head.rev).toBe(1);
    expect(b.head.summary).toMatchObject({ name: '기사', games: 3, oil: 30 });
    const got = await core.load(0);
    expect(got.data?.items['dbr-chronicle']).toContain('"games":3');
    // 판 번호가 같으면 묶음은 빼고 요약만
    expect((await core.load(1)).data).toBeUndefined();

    // 기기 B가 먼저 올림 → 기기 A가 옛 번호(1)로 올리면 엇갈림
    expect(await core.save(data(5), 1)).toMatchObject({ rev: 2 });
    const clash = await core.save(data(4), 1);
    expect(clash).toMatchObject({ conflict: { rev: 2, summary: { games: 5 } } });
    // 이 기기 기록 쓰기 = 덮어쓰기
    expect(await core.save(data(4), 1, true)).toMatchObject({ rev: 3 });
    expect((await core.load(0)).summary).toMatchObject({ games: 4 });

    // 틀린 묶음은 거절
    expect(await core.save({ version: 1, items: { 'dbr-server': 'x' } }, 3)).toContain('모르는');
  });

  it('접속 표: 기한이 지나면 무효, 기기 수 상한, 로그아웃·계정 지우기', async () => {
    let now = 0;
    let n = 0;
    const store = memStore();
    const core = new AccountCore(store, () => now, () => `t${n++}`.padEnd(32, 'z'));
    const first = await core.login();
    for (let i = 0; i < SESSION_MAX; i++) await core.login();
    expect(await core.check(first.secret)).toBe(false);
    const s = await core.login();
    now += SESSION_TTL - 1;
    expect(await core.check(s.secret)).toBe(true); // 쓰면 기한이 늘어남
    now += SESSION_TTL - 1;
    expect(await core.check(s.secret)).toBe(true);
    now += SESSION_TTL + 1;
    expect(await core.check(s.secret)).toBe(false);

    const t = await core.login();
    await core.logout(t.secret);
    expect(await core.check(t.secret)).toBe(false);

    const u = await core.login();
    await core.save(data(1), 0);
    await core.remove();
    expect(await core.check(u.secret)).toBe(false);
    expect(store.map.has('save')).toBe(false);
  });
});

describe('구글 접근 토큰 확인', () => {
  const TOKEN = 'ya29.test-token_1234567890';
  const reply = (info: unknown, status = 200, me: unknown = {}, meStatus = 200) => async (url: string, init?: RequestInit) => {
    if (url.includes('tokeninfo')) {
      expect(url).toContain(encodeURIComponent(TOKEN));
      return new Response(JSON.stringify(info), { status });
    }
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${TOKEN}`);
    return new Response(JSON.stringify(me), { status: meStatus });
  };
  const info = { aud: CLIENT, azp: CLIENT, sub: good.sub, scope: 'openid', exp: String(NOW + 3000) };

  it('이 게임에 준 토큰이면 계정 번호 (예전 ID 토큰 로그인과 같은 번호)', async () => {
    expect(await verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply(info))).toEqual({ sub: good.sub });
    // 계정 번호가 빠졌으면 구글에 한 번 더 물음
    expect(await verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply({ ...info, sub: undefined }, 200, { sub: good.sub }))).toEqual({ sub: good.sub });
  });

  it('다른 앱의 토큰·지난 토큰·가짜 토큰은 막음', async () => {
    expect(await verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply({ ...info, aud: 'someone-else' }))).toContain('이 게임');
    expect(await verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply({ ...info, aud: undefined }))).toContain('이 게임');
    expect(await verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply({ ...info, exp: String(NOW - 1) }))).toContain('기한');
    expect(await verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply({ ...info, exp: undefined }))).toContain('기한');
    expect(await verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply({ error: 'invalid_token' }, 400))).toContain('인정하지');
    expect(await verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply({ ...info, sub: undefined }, 200, {}, 401))).toContain('계정 번호');
    expect(await verifyGoogleAccessToken('짧음&x=1', CLIENT, NOW, reply(info))).toContain('모양');
    expect(await verifyGoogleAccessToken(TOKEN, '', NOW, reply(info))).toContain('켜져 있지');
  });

  it('구글이 답하지 않으면 던짐 (틀린 토큰과 구별)', async () => {
    await expect(verifyGoogleAccessToken(TOKEN, CLIENT, NOW, reply({}, 503))).rejects.toThrow();
  });
});

describe('안드로이드 앱 로그인 (브라우저를 거침) [제안 2026-12-31]', () => {
  const make = () => {
    const box = new Map<string, unknown>();
    const store: AccountStore = {
      get: async <T>(k: string) => structuredClone(box.get(k)) as T | undefined,
      put: async (k: string, v: unknown) => void box.set(k, structuredClone(v)),
      delete: async (ks: string[]) => ks.forEach((k) => box.delete(k)),
    };
    const clock = { now: 1000 };
    let n = 0;
    return { clock, core: new AccountCore(store, () => clock.now, () => String(++n).padStart(32, 'x')) };
  };

  it('비밀 글자를 가진 앱만 코드를 접속 표로 바꿀 수 있고, 코드는 한 번만', async () => {
    const { core } = make();
    const code = await core.appCode(await appChallenge('비밀'));
    const got = await core.claim(code, '비밀');
    expect(got && (await core.check(got.secret))).toBe(true);
    expect(await core.claim(code, '비밀')).toBeNull();
  });

  it('비밀 글자가 틀리면 받지 못하고, 그 코드도 못 쓰게 됨', async () => {
    const { core } = make();
    const code = await core.appCode(await appChallenge('비밀'));
    expect(await core.claim(code, '남의 것')).toBeNull();
    expect(await core.claim(code, '비밀')).toBeNull();
  });

  it('5분이 지났거나 다른 코드면 안 됨', async () => {
    const { core, clock } = make();
    const code = await core.appCode(await appChallenge('비밀'));
    expect(await core.claim('y'.repeat(32), '비밀')).toBeNull();
    clock.now += APP_CODE_TTL + 1;
    expect(await core.claim(code, '비밀')).toBeNull();
  });
});
