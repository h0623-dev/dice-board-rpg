import { describe, expect, it } from 'vitest';
import { markPieceRendered, safePath, type Manifest } from '../scripts/lib/manifest';
import { TRIPO_BASE, TRIPO_MODEL, TripoError, createTripoClient, type FetchLike } from '../scripts/lib/tripo';

interface Call {
  url: string;
  init?: RequestInit;
}

/** 경로별로 정해 둔 응답을 차례로 돌려주는 가짜 Tripo 서버 */
function fakeServer(routes: Record<string, Response[]>) {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const key = `${init?.method ?? 'GET'} ${url}`;
    const queue = routes[key];
    if (!queue || queue.length === 0) throw new Error(`예상하지 못한 요청: ${key}`);
    return queue.shift()!;
  };
  return { fetch, calls };
}

const ok = (data: unknown) => new Response(JSON.stringify({ code: 0, data }), { status: 200 });

describe('Tripo 클라이언트', () => {
  it('업로드 → 작업 생성 → 대기 → 다운로드', async () => {
    const sleeps: number[] = [];
    const server = fakeServer({
      [`POST ${TRIPO_BASE}/files`]: [ok({ file_token: 'file_1' })],
      [`POST ${TRIPO_BASE}/generation/image-to-model`]: [ok({ task_id: 't1' })],
      [`GET ${TRIPO_BASE}/tasks/t1`]: [
        ok({ task_id: 't1', status: 'queued', progress: 0 }),
        new Response(JSON.stringify({ code: 1007, message: 'rate limited' }), { status: 429, headers: { 'Retry-After': '3' } }),
        ok({ task_id: 't1', status: 'success', progress: 100, output: { model_url: 'https://cdn.test/m.glb' }, credits_consumed: 30 }),
      ],
      ['GET https://cdn.test/m.glb']: [new Response(new Uint8Array([1, 2, 3]))],
    });
    const client = createTripoClient('tsk_test', { fetch: server.fetch, sleep: async (ms) => void sleeps.push(ms) });

    const token = await client.uploadImage(new Uint8Array([9]), 'ragen.png');
    expect(token).toBe('file_1');
    const upload = server.calls[0];
    expect((upload.init?.headers as Record<string, string>).Authorization).toBe('Bearer tsk_test');
    expect((upload.init?.body as FormData).get('file')).toBeInstanceOf(Blob);

    const taskId = await client.imageToModel(token);
    const body = JSON.parse(server.calls[1].init!.body as string);
    expect(body).toMatchObject({ input: 'file_1', model: TRIPO_MODEL, texture: true, orientation: 'align_image', face_limit: 30000 });

    const progress: string[] = [];
    const done = await client.waitForTask(taskId, (t) => progress.push(t.status));
    expect(progress).toEqual(['queued', 'success']);
    expect(sleeps).toEqual([2000, 3000]); // 일반 대기 2초, 429는 Retry-After 3초
    expect(done.credits_consumed).toBe(30);

    expect([...(await client.download(done.output!.model_url!))]).toEqual([1, 2, 3]);
    // CDN 다운로드에는 API 키를 보내지 않음
    expect(server.calls.at(-1)!.init).toBeUndefined();
  });

  it('오류 응답은 메시지와 해결 방법을 담아 TripoError로', async () => {
    const server = fakeServer({
      [`GET ${TRIPO_BASE}/account/balance`]: [
        new Response(JSON.stringify({ code: 2010, status: 'error', message: 'Insufficient balance', suggestion: 'Please top up your balance' }), { status: 402 }),
      ],
    });
    const client = createTripoClient('tsk_test', { fetch: server.fetch });
    const err = await client.balance().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TripoError);
    expect((err as TripoError).code).toBe(2010);
    expect((err as Error).message).toContain('Please top up');
  });

  it('실패한 작업은 오류, 키가 없으면 시작하지 않음', async () => {
    const server = fakeServer({ [`GET ${TRIPO_BASE}/tasks/t2`]: [ok({ task_id: 't2', status: 'failed', error_message: 'bad image' })] });
    const client = createTripoClient('tsk_test', { fetch: server.fetch, sleep: async () => {} });
    await expect(client.waitForTask('t2')).rejects.toThrow('bad image');
    expect(() => createTripoClient('')).toThrow('TRIPO_API_KEY');
  });
});

describe('아트 manifest 도우미', () => {
  it('허용 폴더 밖으로는 쓰지 않는다', () => {
    expect(safePath('/repo', 'art/models/chessmen/a.glb', 'art/models/')).toContain('a.glb');
    expect(() => safePath('/repo', '../outside.glb', 'art/models/')).toThrow('허용되지 않은');
    expect(() => safePath('/repo', 'art/models/../../x.glb', 'art/models/')).toThrow('허용되지 않은');
    expect(() => safePath('/repo', 'src/main.ts', 'art/models/')).toThrow('허용되지 않은');
  });

  it('렌더로 만드는 말 그림만 generated로 바꾼다', () => {
    const m: Manifest = {
      version: 1,
      styleGuide: '',
      assets: [
        { id: 'chessman-piece-ragen', path: 'assets/p.png', kind: 'chessman-piece', status: 'requested', producer: 'render' },
        { id: 'chessman-card-ragen', path: 'assets/c.png', kind: 'chessman-card', status: 'requested' },
      ],
    };
    const e = markPieceRendered(m, 'chessman-piece-ragen', '2026-12-09', { yaw: -35 });
    expect(e).toMatchObject({ status: 'generated', tool: 'render', generatedAt: '2026-12-09', renderSettings: { yaw: -35 } });
    expect(() => markPieceRendered(m, 'chessman-card-ragen', '2026-12-09', {})).toThrow('말 그림이 아닙니다');
  });
});
