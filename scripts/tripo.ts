/// <reference types="node" />
// Tripo 3D 모델 만들기 (체스맨 기준 그림 → GLB). 사용법은 art/STYLE_GUIDE.md 6절.
//   npm run tripo -- balance                       남은 크레딧
//   npm run tripo -- model chessman-model-ragen     한 개 만들기
//   npm run tripo -- model --all                    만들 차례인 것 모두 (2개 이상이면 --yes 필요)
//   --dry-run                                       API를 부르지 않고 할 일과 예상 비용만 출력
// API 키: 환경 변수 TRIPO_API_KEY 또는 .env.local 파일의 TRIPO_API_KEY=... (git에 올라가지 않음)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { entry, pendingModels, readManifest, safePath, today, writeManifest, type ManifestEntry } from './lib/manifest';
import { TRIPO_COST_PER_MODEL, TRIPO_MODEL, createTripoClient, type TripoClient } from './lib/tripo';

const root = process.cwd();
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);

function loadApiKey(): string {
  if (process.env.TRIPO_API_KEY) return process.env.TRIPO_API_KEY.trim();
  const file = join(root, '.env.local');
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*TRIPO_API_KEY\s*=\s*(.+?)\s*$/);
      if (m) return m[1].replace(/^["']|["']$/g, '');
    }
  }
  throw new Error('TRIPO_API_KEY가 없습니다. 프로젝트 폴더의 .env.local 파일에 TRIPO_API_KEY=... 한 줄을 넣어 주세요.');
}

function save(relPath: string, bytes: Uint8Array): void {
  const abs = safePath(root, relPath, 'art/models/');
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, bytes);
}

async function makeModel(client: TripoClient, id: string): Promise<void> {
  const m = readManifest(root);
  const e: ManifestEntry = entry(m, id);
  if (e.producer !== 'tripo') throw new Error(`${id}는 Tripo로 만드는 항목이 아닙니다`);
  if (!e.source) throw new Error(`${id}에 source(기준 그림 id)가 없습니다`);
  const src = entry(m, e.source);
  const srcFile = join(root, src.path);

  let taskId = e.tripoTaskId;
  if (taskId) {
    // 이전 실행에서 만든 작업을 이어받음 (요금 중복 방지)
    const t = await client.getTask(taskId);
    if (['failed', 'cancelled', 'banned', 'expired'].includes(t.status) || t.files_expired) {
      console.log(`  이전 작업 ${taskId}: ${t.status}${t.files_expired ? ' (파일 만료)' : ''} → 새로 만듭니다`);
      taskId = undefined;
    } else {
      console.log(`  이전 작업 ${taskId} 이어받음 (${t.status})`);
    }
  }
  if (!taskId) {
    if (!existsSync(srcFile)) throw new Error(`기준 그림이 아직 없습니다: ${src.path} (Codex가 ${src.id}를 먼저 그려야 함)`);
    console.log(`  업로드: ${src.path}`);
    const token = await client.uploadImage(new Uint8Array(readFileSync(srcFile)), basename(srcFile));
    taskId = await client.imageToModel(token);
    e.tripoTaskId = taskId;
    writeManifest(root, m);
    console.log(`  작업 생성: ${taskId} (모델 ${TRIPO_MODEL})`);
  }

  let last = -1;
  const done = await client.waitForTask(taskId, (t) => {
    const p = t.progress ?? 0;
    if (p !== last) {
      last = p;
      console.log(`  ${t.status} ${p}%`);
    }
  });
  const url = done.output?.model_url;
  if (!url) throw new Error(`작업 ${taskId}에 모델 주소가 없습니다`);
  save(e.path, await client.download(url));
  if (done.output?.rendered_image_url) {
    save(e.path.replace(/\.glb$/i, '.preview.png'), await client.download(done.output.rendered_image_url));
  }
  e.status = 'generated';
  e.generatedAt = today();
  e.tool = 'tripo';
  if (done.credits_consumed !== undefined) e.credits = done.credits_consumed;
  writeManifest(root, m);
  console.log(`  저장: ${e.path}${done.cost_amount ? ` (비용 ${done.cost_amount}달러)` : ''}`);
}

async function main(): Promise<void> {
  const [cmd, ...rest] = args.filter((a) => !a.startsWith('--'));
  if (cmd === 'balance') {
    const b = await createTripoClient(loadApiKey()).balance();
    console.log(`잔액: ${b.balance_amount ?? b.balance} ${b.currency ?? ''} (작업 중 묶인 금액 ${b.frozen})`);
    return;
  }
  if (cmd !== 'model') {
    console.log('사용법: npm run tripo -- balance | model <id...> | model --all [--yes] [--dry-run]');
    return;
  }
  const m = readManifest(root);
  let ids = rest;
  if (flag('all')) {
    const { ready, waiting } = pendingModels(root, m);
    for (const w of waiting) console.log(`대기: ${w.id} (기준 그림 ${w.source ?? '?'} 없음)`);
    ids = ready.map((e) => e.id);
  }
  if (ids.length === 0) {
    console.log('만들 모델이 없습니다.');
    return;
  }
  for (const id of ids) entry(m, id);
  const cost = (ids.length * TRIPO_COST_PER_MODEL).toFixed(2);
  console.log(`만들 모델 ${ids.length}개: ${ids.join(', ')} — 예상 비용 약 ${cost}달러`);
  if (flag('dry-run')) return;
  if (ids.length > 1 && !flag('yes')) {
    console.log('2개 이상은 비용 확인을 위해 --yes를 붙여 다시 실행하세요.');
    return;
  }
  const client = createTripoClient(loadApiKey());
  let failed = 0;
  for (const id of ids) {
    console.log(`▶ ${id}`);
    try {
      await makeModel(client, id);
    } catch (err) {
      failed += 1;
      console.error(`  실패: ${(err as Error).message}`);
    }
  }
  if (failed > 0) process.exitCode = 1;
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exitCode = 1;
});
