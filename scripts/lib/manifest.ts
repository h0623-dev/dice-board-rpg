/// <reference types="node" />
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';

/** art/manifest.json 항목. 형식은 AGENTS.md */
export interface ManifestEntry {
  id: string;
  path: string;
  kind: string;
  status: 'requested' | 'generated' | 'approved' | 'revise' | string;
  /** codex(기본) | tripo | render */
  producer?: string;
  source?: string;
  generatedAt?: string;
  tool?: string;
  notes?: string;
  /** Tripo 작업 번호. 다시 실행해도 같은 작업을 이어받아 요금이 두 번 나가지 않게 함 */
  tripoTaskId?: string;
  credits?: number;
  [key: string]: unknown;
}

export interface Manifest {
  version: number;
  styleGuide: string;
  assets: ManifestEntry[];
}

export const MANIFEST_PATH = 'art/manifest.json';

export function readManifest(root: string): Manifest {
  return JSON.parse(readFileSync(join(root, MANIFEST_PATH), 'utf8')) as Manifest;
}

export function writeManifest(root: string, m: Manifest): void {
  writeFileSync(join(root, MANIFEST_PATH), scrubLocalPaths(JSON.stringify(m, null, 2), root) + '\n');
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 공개 저장소용: JSON 글 안의 내 컴퓨터 경로를 지움.
 * 저장소 위치는 상대 경로로 줄이고, 남은 사용자 홈 경로(C:\Users\이름, /Users/이름, /home/이름)는 ~로 바꿈.
 */
export function scrubLocalPaths(json: string, root: string): string {
  let out = json;
  const fwd = root.replace(/\\/g, '/');
  for (const r of [fwd, root.replace(/\\/g, '\\\\')]) {
    out = out.replace(new RegExp(`/?${escapeRe(r)}(?:/|\\\\\\\\)?`, 'gi'), '');
  }
  return out
    .replace(/[A-Za-z]:(?:\/|\\\\)+Users(?:\/|\\\\)+[^/\\"<>\s]+/gi, '~')
    .replace(/\/(?:Users|home)\/[^/"<>\s]+/g, '~');
}

export function entry(m: Manifest, id: string): ManifestEntry {
  const e = m.assets.find((a) => a.id === id);
  if (!e) throw new Error(`manifest에 없는 id: ${id}`);
  return e;
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** 저장소 밖이나 허용 폴더 밖으로 쓰지 못하게 막는다 */
export function safePath(root: string, relPath: string, allowedPrefix: string): string {
  const norm = normalize(relPath).split(sep).join('/');
  if (norm.startsWith('..') || norm.startsWith('/') || /^[a-zA-Z]:/.test(norm) || !norm.startsWith(allowedPrefix)) {
    throw new Error(`허용되지 않은 경로: ${relPath}`);
  }
  return join(root, norm);
}

export function fileExists(root: string, relPath: string): boolean {
  return existsSync(join(root, relPath));
}

/** Tripo로 만들 차례인 모델: producer=tripo, requested/revise, 원본 그림이 있음 */
export function pendingModels(root: string, m: Manifest): { ready: ManifestEntry[]; waiting: ManifestEntry[] } {
  const todo = m.assets.filter((a) => a.producer === 'tripo' && (a.status === 'requested' || a.status === 'revise'));
  const ready = todo.filter((a) => a.source && fileExists(root, entry(m, a.source).path));
  return { ready, waiting: todo.filter((a) => !ready.includes(a)) };
}

/** 렌더 도구가 저장할 수 있는 말 그림인지 검사하고 상태를 갱신 */
export function markPieceRendered(m: Manifest, id: string, date: string, settings: Record<string, unknown>): ManifestEntry {
  const e = entry(m, id);
  if (e.kind !== 'chessman-piece' || e.producer !== 'render') throw new Error(`${id}는 렌더로 만드는 말 그림이 아닙니다`);
  e.status = 'generated';
  e.generatedAt = date;
  e.tool = 'render';
  e.renderSettings = settings;
  return e;
}
