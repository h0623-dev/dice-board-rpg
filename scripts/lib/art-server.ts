/// <reference types="node" />
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import { entry, markPieceRendered, readManifest, safePath, today, writeManifest } from './manifest';

/** 렌더 결과(게임용 투명 webp)가 들어갈 수 있는 폴더 */
export const PIECES_DIR = 'assets/images/chessmen/pieces/';
const PNG_PREFIX = 'data:image/png;base64,';
const MAX_BODY = 8 * 1024 * 1024;

function json(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
      if (body.length > MAX_BODY) reject(new Error('요청이 너무 큽니다'));
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

/** 렌더 도구가 보는 말 그림 목록 */
export function pieceList(root: string) {
  const m = readManifest(root);
  return m.assets
    .filter((a) => a.kind === 'chessman-piece' && a.producer === 'render')
    .map((a) => {
      const model = a.source ? entry(m, a.source) : null;
      return {
        id: a.id,
        path: a.path,
        status: a.status,
        model: model?.path ?? null,
        modelReady: model ? existsSync(join(root, model.path)) : false,
      };
    });
}

/** 개발 서버 전용: 체스맨 말 그림 렌더 도구(tools/render-pieces.html)의 저장 창구 */
export function artToolsPlugin(): Plugin {
  return {
    name: 'art-tools',
    apply: 'serve',
    configureServer(server) {
      // Codex가 그림 파일을 쓰는 중에 감시하면 EBUSY가 나서 서버가 죽음 → 경고만 남기고 계속
      server.watcher.on('error', (err) => server.config.logger.warn(`[watch] ${(err as Error).message}`));
      const root = server.config.root;
      server.middlewares.use('/__art/pieces', (_req, res) => {
        try {
          json(res, 200, pieceList(root));
        } catch (err) {
          json(res, 500, { error: (err as Error).message });
        }
      });
      server.middlewares.use('/__art/piece', (req, res) => {
        if (req.method !== 'POST') return json(res, 405, { error: 'POST만 됩니다' });
        readBody(req)
          .then(async (raw) => {
            const { id, png, settings } = JSON.parse(raw) as { id: string; png: string; settings?: Record<string, unknown> };
            if (typeof png !== 'string' || !png.startsWith(PNG_PREFIX)) throw new Error('PNG 데이터가 아닙니다');
            const m = readManifest(root);
            const e = markPieceRendered(m, id, today(), settings ?? {});
            // 휴대폰 첫 로딩: manifest size(384) 투명 webp로 줄여 저장 (codex-art 후처리와 같은 형식)
            e.path = e.path.replace(/\.png$/, '.webp');
            const abs = safePath(root, e.path, PIECES_DIR);
            mkdirSync(dirname(abs), { recursive: true });
            const size = Number(String(e.size ?? '384x384').split('x')[0]);
            const { default: sharp } = await import('sharp');
            writeFileSync(abs, await sharp(Buffer.from(png.slice(PNG_PREFIX.length), 'base64')).resize(size, size).webp({ quality: 90, alphaQuality: 100 }).toBuffer());
            writeManifest(root, m);
            json(res, 200, { ok: true, path: e.path });
          })
          .catch((err: Error) => json(res, 400, { ok: false, error: err.message }));
      });
    },
  };
}
