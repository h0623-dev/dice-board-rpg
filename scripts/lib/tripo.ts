/**
 * Tripo 3D API v3 최소 클라이언트 (이미지 → 3D 모델).
 * 공식 문서: https://developers.tripo3d.ai/en/docs/introduction
 * fetch를 주입받아 테스트에서는 가짜 서버를 쓴다.
 */

export const TRIPO_BASE = 'https://openapi.tripo3d.ai/v3';
/** 이미지 → 3D 권장 모델 (2026-12 문서 기준) */
export const TRIPO_MODEL = 'v3.1-20260211';
/** 표준 텍스처 이미지 → 3D 1건 가격(달러). 1 크레딧 = 0.01달러 */
export const TRIPO_COST_PER_MODEL = 0.3;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ImageToModelParams {
  model?: string;
  texture?: boolean;
  pbr?: boolean;
  orientation?: 'default' | 'align_image';
  enable_image_autofix?: boolean;
  /** 삼각형 수 상한. 512px 말 그림에는 3만이면 충분 */
  face_limit?: number;
  texture_quality?: 'fast' | 'standard' | 'detailed' | 'extreme';
}

export const DEFAULT_PARAMS: Required<Omit<ImageToModelParams, 'texture_quality'>> = {
  model: TRIPO_MODEL,
  texture: true,
  pbr: true,
  orientation: 'align_image',
  enable_image_autofix: true,
  face_limit: 30000,
};

export interface TripoTask {
  task_id: string;
  type?: string;
  status: string;
  progress?: number;
  output?: { model_url?: string; rendered_image_url?: string };
  error_code?: number;
  error_message?: string;
  credits_consumed?: number;
  cost_amount?: string;
  files_expired?: boolean;
  files_expire_at?: string;
}

export class TripoError extends Error {
  constructor(
    message: string,
    readonly code: number | null,
    readonly httpStatus: number,
  ) {
    super(message);
    this.name = 'TripoError';
  }
}

const DONE_OK = 'success';
const DONE_FAIL = ['failed', 'cancelled', 'banned', 'expired'];

export interface TripoClientOptions {
  fetch?: FetchLike;
  base?: string;
  sleep?: (ms: number) => Promise<void>;
}

export function createTripoClient(apiKey: string, opts: TripoClientOptions = {}) {
  if (!apiKey) throw new Error('TRIPO_API_KEY가 없습니다');
  const doFetch: FetchLike = opts.fetch ?? ((input, init) => fetch(input, init));
  const base = opts.base ?? TRIPO_BASE;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  /** 공통 응답 {code: 0, data} 처리. 429(속도·동시 실행 제한)는 기다렸다 다시 시도 */
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const res = await doFetch(`${base}${path}`, {
        ...init,
        headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${apiKey}` },
      });
      const body = (await res.json().catch(() => null)) as { code?: number; data?: T; message?: string; suggestion?: string } | null;
      if (res.status === 429 && attempt < 5) {
        const retry = Number(res.headers.get('Retry-After'));
        await sleep(Number.isFinite(retry) && retry > 0 ? retry * 1000 : Math.min(32, 2 ** attempt) * 1000);
        continue;
      }
      if (!res.ok || !body || body.code !== 0) {
        const msg = [body?.message ?? `HTTP ${res.status}`, body?.suggestion].filter(Boolean).join(' — ');
        throw new TripoError(`Tripo ${path}: ${msg}`, body?.code ?? null, res.status);
      }
      return body.data as T;
    }
  }

  return {
    /** 이미지 업로드 → file_token (PNG·JPEG, 20MB 이하) */
    async uploadImage(bytes: Uint8Array, filename: string): Promise<string> {
      const type = filename.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
      const form = new FormData();
      form.append('file', new Blob([bytes as BlobPart], { type }), filename);
      const data = await call<{ file_token: string }>('/files', { method: 'POST', body: form });
      return data.file_token;
    },

    /** 이미지 → 3D 작업 생성 → task_id (요금은 성공했을 때만 차감) */
    async imageToModel(input: string, params: ImageToModelParams = {}): Promise<string> {
      const body = { input, ...DEFAULT_PARAMS, ...params };
      const data = await call<{ task_id: string }>('/generation/image-to-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return data.task_id;
    },

    async getTask(taskId: string): Promise<TripoTask> {
      return call<TripoTask>(`/tasks/${encodeURIComponent(taskId)}`);
    },

    /** 끝날 때까지 기다림. 실패·취소면 오류 */
    async waitForTask(taskId: string, onProgress?: (t: TripoTask) => void, timeoutMs = 20 * 60 * 1000): Promise<TripoTask> {
      const started = Date.now();
      for (;;) {
        const t = await this.getTask(taskId);
        onProgress?.(t);
        if (t.status === DONE_OK) return t;
        if (DONE_FAIL.includes(t.status)) {
          throw new TripoError(`작업 ${taskId} ${t.status}: ${t.error_message ?? ''}`.trim(), t.error_code ?? null, 200);
        }
        if (Date.now() - started > timeoutMs) throw new TripoError(`작업 ${taskId} 시간 초과 (상태 ${t.status})`, null, 0);
        await sleep(2000);
      }
    },

    /** 결과 파일 받기 (CDN 주소라 인증 헤더 없이) */
    async download(url: string): Promise<Uint8Array> {
      const res = await doFetch(url);
      if (!res.ok) throw new TripoError(`다운로드 실패 HTTP ${res.status}: ${url}`, null, res.status);
      return new Uint8Array(await res.arrayBuffer());
    },

    async balance(): Promise<{ balance: number; frozen: number; currency?: string; balance_amount?: string }> {
      return call('/account/balance');
    },
  };
}

export type TripoClient = ReturnType<typeof createTripoClient>;
