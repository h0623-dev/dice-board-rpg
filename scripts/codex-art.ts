/// <reference types="node" />
// Codex로 manifest 그림 그리기 (PC는 Codex 앱의 codex.exe, 클라우드는 npm으로 설치한 codex를 불러 씀, ChatGPT 로그인 사용)
//   npm run codex-art -- list                           그릴 차례인 항목과 기다리는 항목
//   npm run codex-art -- chessman-card-belk ...         지정한 항목만
//   npm run codex-art -- --all [--kind chessman-card]   그릴 차례인 것 모두 (한 장씩 차례로)
//   npm run codex-art -- webp chessman-card-belk ...    이미 있는 그림을 게임용 크기·webp로 다시 줄이기
//   --dry-run                                           Codex를 부르지 않고 할 일과 지시문만 출력
// 끝나면 manifest size로 자동으로 줄임 (휴대폰 첫 로딩): 카드 일러스트 → 576×768 webp, 3D 기준 그림 → 1024×1024 JPEG, 앱 아이콘 → 512×512,
//   말 그림·수문장 → 투명 여백 자르고 384×384 투명 webp (발 아래 8%, 투명 배경이 아니면 revise), 발판 아이콘 → 256×256 투명 webp (여백 10%), 맵 배경 → 1536×1024 webp
// 맵 배경은 배치 안내도(npm run map-guide)가 있으면 함께 보내 길 자리를 비워 두게 함
// Codex 위치: 환경 변수 CODEX_BIN → PATH의 codex → 설치된 Codex 앱(Get-AppxPackage OpenAI.Codex)
// Codex 모델: GPT-6.3-Astra (gpt-6.3-astra, 사용자 지시 2026-12-12). --model 또는 환경 변수 CODEX_ART_MODEL로 바꿀 수 있음
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codexPrompt, pendingCodexArt, referencesFor } from './lib/codex-art';
import { entry, fileExists, readManifest, writeManifest } from './lib/manifest';
import sharp from 'sharp';

// 같은 파일을 읽고 바로 덮어쓰므로 sharp 캐시를 끔 (윈도에서 파일 잠김·옛 내용 방지)
sharp.cache(false);

const root = process.cwd();
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

/** 그림을 그리는 Codex 모델 (사용자 지시 2026-12-12 「아스트라 6.3」) */
const MODEL = option('model') ?? process.env.CODEX_ART_MODEL ?? 'gpt-6.3-astra';

function findCodex(): string {
  if (process.env.CODEX_BIN && existsSync(process.env.CODEX_BIN)) return process.env.CODEX_BIN;
  if (spawnSync('codex', ['--version'], { encoding: 'utf8' }).status === 0) return 'codex';
  if (process.platform === 'win32') {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', '(Get-AppxPackage -Name OpenAI.Codex).InstallLocation'], { encoding: 'utf8' });
    const dir = r.stdout?.trim().split(/\r?\n/).pop();
    const exe = dir ? join(dir, 'app', 'resources', 'codex.exe') : '';
    if (exe && existsSync(exe)) return exe;
  }
  throw new Error('Codex를 찾지 못했습니다. Codex 앱을 설치하고 로그인하거나, 환경 변수 CODEX_BIN에 codex 실행 파일 경로를 넣어 주세요.');
}

/** 앱 아이콘은 manifest 크기(512×512 PNG)로 줄임 */
async function fitIcon(id: string): Promise<void> {
  const m = readManifest(root);
  const e = entry(m, id);
  if (e.kind !== 'app-icon' || !fileExists(root, e.path)) return;
  const [w, h] = String(e.size ?? '512x512').split('x').map(Number);
  const src = join(root, e.path);
  const meta = await sharp(src).metadata();
  if (meta.width === w && meta.height === h) return;
  const buf = await sharp(src).resize(w, h, { fit: 'cover' }).png().toBuffer();
  writeFileSync(src, buf);
  e.notes = `${e.notes ?? ''} / 원본 ${meta.width}x${meta.height} → ${w}x${h}`;
  writeManifest(root, m);
}

/** 말 그림·수문장: 투명 여백을 자르고 정사각형(manifest size, 384) 안에 높이 84%, 발 아래 8% 여백 (3D 렌더 도구와 같은 기준), 투명 webp */
async function fitPiece(id: string): Promise<void> {
  const m = readManifest(root);
  const e = entry(m, id);
  if ((e.kind !== 'chessman-piece' && e.kind !== 'keeper') || !fileExists(root, e.path)) return;
  const size = Number(String(e.size ?? '384x384').split('x')[0]);
  const src = join(root, e.path);
  const meta = await sharp(src).metadata();
  if (!meta.hasAlpha) {
    e.notes = `${e.notes ?? ''} / 주의: 투명 배경이 아님 (다시 그려야 함)`;
    e.status = 'revise';
    writeManifest(root, m);
    return;
  }
  const trimmed = await sharp(src).trim().png().toBuffer({ resolveWithObject: true });
  const maxH = Math.round(size * 0.84);
  const maxW = Math.round(size * 0.92);
  const s = Math.min(maxH / trimmed.info.height, maxW / trimmed.info.width);
  const [w, h] = [Math.round(trimmed.info.width * s), Math.round(trimmed.info.height * s)];
  const body = await sharp(trimmed.data).resize(w, h).png().toBuffer();
  const bottom = Math.round(size * 0.08);
  const out = await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: body, left: Math.round((size - w) / 2), top: size - bottom - h }])
    .webp({ quality: 90, alphaQuality: 100 })
    .toBuffer();
  const next = e.path.replace(/\.png$/, '.webp');
  writeFileSync(join(root, next), out);
  if (next !== e.path) unlinkSync(src);
  e.path = next;
  e.notes = `${e.notes ?? ''} / 원본 ${meta.width}x${meta.height} → ${size}x${size} 투명 webp (인물 ${w}x${h})`;
  writeManifest(root, m);
}

/**
 * 전투 동작 그림: 투명 여백을 자르고 576×384 안에, 서 있는 말 그림과 인물 크기가 맞게 놓음
 * (말 그림은 384 높이에 인물 84%. 동작은 자세에 따라 키가 달라 달리기 0.78·한 방 0.8·뛰기 0.8 배, 발 아래 8%)
 */
async function fitPose(id: string): Promise<void> {
  const m = readManifest(root);
  const e = entry(m, id);
  if (e.kind !== 'chessman-pose' || !fileExists(root, e.path)) return;
  const [W, H] = String(e.size ?? '576x384').split('x').map(Number);
  const src = join(root, e.path);
  const meta = await sharp(src).metadata();
  if (meta.format === 'webp' && meta.width === W && meta.height === H) return;
  if (!meta.hasAlpha) {
    e.notes = `${e.notes ?? ''} / 주의: 투명 배경이 아님 (다시 그려야 함)`;
    e.status = 'revise';
    writeManifest(root, m);
    return;
  }
  const trimmed = await sharp(src).trim().png().toBuffer({ resolveWithObject: true });
  const k = id.endsWith('-run') ? 0.78 : 0.8;
  const s = Math.min((H * 0.84 * k) / trimmed.info.height, (W * 0.96) / trimmed.info.width);
  const [w, h] = [Math.round(trimmed.info.width * s), Math.round(trimmed.info.height * s)];
  const body = await sharp(trimmed.data).resize(w, h).png().toBuffer();
  const next = e.path.replace(/\.png$/, '.webp');
  await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: body, left: Math.round((W - w) / 2), top: H - Math.round(H * 0.08) - h }])
    .webp({ quality: 88, alphaQuality: 95 })
    .toBuffer()
    .then((b) => writeFileSync(join(root, next), b));
  if (next !== e.path) unlinkSync(src);
  e.path = next;
  e.notes = `${e.notes ?? ''} / 원본 ${meta.width}x${meta.height} → ${W}x${H} 투명 webp (인물 ${w}x${h})`;
  writeManifest(root, m);
}

/** 전신 기준 그림 PNG → 1024×1024 JPEG (저장소 용량을 1/10로) */
async function refToJpeg(id: string): Promise<void> {
  const m = readManifest(root);
  const e = entry(m, id);
  if (e.kind !== 'chessman-ref' || !e.path.endsWith('.png') || !fileExists(root, e.path)) return;
  const src = join(root, e.path);
  const next = e.path.replace(/\.png$/, '.jpg');
  const meta = await sharp(src).metadata();
  await sharp(src).resize(1024, 1024).flatten({ background: '#c8c8c8' }).jpeg({ quality: 92 }).toFile(join(root, next));
  unlinkSync(src);
  e.path = next;
  e.notes = `${e.notes ?? ''} / 원본 ${meta.width}x${meta.height} PNG → 1024x1024 JPEG (저장소 용량)`;
  writeManifest(root, m);
}

/** 맵 배경·타이틀 키 아트 PNG → manifest 크기 webp. 비율이 다르면 가운데 기준으로 잘라 배치 안내도와 좌표를 맞춤 */
async function mapToWebp(id: string): Promise<void> {
  const m = readManifest(root);
  const e = entry(m, id);
  if ((e.kind !== 'map-bg' && e.kind !== 'key-art' && e.kind !== 'battle-concept' && e.kind !== 'scene-bg') || !e.path.endsWith('.png') || !fileExists(root, e.path)) return;
  const [w, h] = String(e.size ?? '1536x1024').split('x').map(Number);
  const src = join(root, e.path);
  const next = e.path.replace(/\.png$/, '.webp');
  const meta = await sharp(src).metadata();
  await sharp(src).resize(w, h, { fit: 'cover' }).webp({ quality: 86 }).toFile(join(root, next));
  unlinkSync(src);
  e.path = next;
  e.notes = `${e.notes ?? ''} / 원본 ${meta.width}x${meta.height} PNG → ${w}x${h} webp`;
  writeManifest(root, m);
}

/** 발판 아이콘: 투명 여백을 자르고 256×256 가운데에 (사방 여백 10%), 투명 webp. 투명 배경이 아니면 revise */
async function fitTileIcon(id: string): Promise<void> {
  const m = readManifest(root);
  const e = entry(m, id);
  if (e.kind !== 'tile-icon' || !e.path.endsWith('.png') || !fileExists(root, e.path)) return;
  const size = Number(String(e.size ?? '256x256').split('x')[0]);
  const src = join(root, e.path);
  const meta = await sharp(src).metadata();
  if (!meta.hasAlpha) {
    e.notes = `${e.notes ?? ''} / 주의: 투명 배경이 아님 (다시 그려야 함)`;
    e.status = 'revise';
    writeManifest(root, m);
    return;
  }
  const trimmed = await sharp(src).trim().png().toBuffer({ resolveWithObject: true });
  const box = Math.round(size * 0.8);
  const s = Math.min(box / trimmed.info.width, box / trimmed.info.height);
  const [w, h] = [Math.round(trimmed.info.width * s), Math.round(trimmed.info.height * s)];
  const body = await sharp(trimmed.data).resize(w, h).png().toBuffer();
  const next = e.path.replace(/\.png$/, '.webp');
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: body, left: Math.round((size - w) / 2), top: Math.round((size - h) / 2) }])
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(join(root, next));
  unlinkSync(src);
  e.path = next;
  e.notes = `${e.notes ?? ''} / 원본 ${meta.width}x${meta.height} → ${size}x${size} webp (상징 ${w}x${h})`;
  writeManifest(root, m);
}

/** 그린 그림을 종류별 게임용 크기·형식으로 줄임 (manifest size 기준). 반환: 최종 경로 */
async function toWebp(id: string): Promise<string> {
  await fitTileIcon(id);
  await fitIcon(id);
  await mapToWebp(id);
  await refToJpeg(id);
  await fitPiece(id);
  await fitPose(id);
  await fitCard(id);
  await fitUi(id);
  return entry(readManifest(root), id).path;
}

/** 카드 일러스트·아이템 카드 → manifest size(체스맨 576×768, 아이템 512×768) webp. 이미 webp여도 크면 다시 줄임 (같은 이름, manifest 경로 갱신) */
async function fitCard(id: string): Promise<void> {
  const m = readManifest(root);
  const e = entry(m, id);
  if ((e.kind !== 'chessman-card' && e.kind !== 'item-card') || !fileExists(root, e.path)) return;
  const [w, h] = String(e.size ?? '576x768').split('x').map(Number);
  const src = join(root, e.path);
  const meta = await sharp(src).metadata();
  if (meta.format === 'webp' && meta.width === w && meta.height === h) return;
  const out = await sharp(src).resize(w, h, { fit: 'cover', position: 'top' }).webp({ quality: 88 }).toBuffer();
  const next = e.path.replace(/\.png$/, '.webp');
  writeFileSync(join(root, next), out);
  if (next !== e.path) unlinkSync(src);
  e.path = next;
  e.notes = `${e.notes ?? ''} / 원본 ${meta.width}x${meta.height} ${meta.format} → ${w}x${h} webp`;
  writeManifest(root, m);
}

/**
 * 화면 장식 그림: ui-texture(이어 붙이는 바탕) → manifest size로 잘라 webp,
 * ui-part(단추·인장·띠)·fx(전투 효과) → 투명 여백을 자르고 size 상자 안에 가운데(여백 3%), 투명 webp. 투명 배경이 아니면 revise
 */
async function fitUi(id: string): Promise<void> {
  const m = readManifest(root);
  const e = entry(m, id);
  if ((e.kind !== 'ui-texture' && e.kind !== 'ui-part' && e.kind !== 'fx') || !e.path.endsWith('.png') || !fileExists(root, e.path)) return;
  const [w, h] = String(e.size ?? '512x512').split('x').map(Number);
  const src = join(root, e.path);
  const meta = await sharp(src).metadata();
  const next = e.path.replace(/\.png$/, '.webp');
  if (e.kind === 'ui-texture') {
    await sharp(src).resize(w, h, { fit: 'cover' }).webp({ quality: 86 }).toFile(join(root, next));
  } else {
    if (!meta.hasAlpha) {
      e.notes = `${e.notes ?? ''} / 주의: 투명 배경이 아님 (다시 그려야 함)`;
      e.status = 'revise';
      writeManifest(root, m);
      return;
    }
    const trimmed = await sharp(src).trim().png().toBuffer({ resolveWithObject: true });
    const s = Math.min((w * 0.94) / trimmed.info.width, (h * 0.94) / trimmed.info.height);
    const [bw, bh] = [Math.round(trimmed.info.width * s), Math.round(trimmed.info.height * s)];
    const body = await sharp(trimmed.data).resize(bw, bh).png().toBuffer();
    await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: body, left: Math.round((w - bw) / 2), top: Math.round((h - bh) / 2) }])
      .webp({ quality: 90, alphaQuality: 100 })
      .toFile(join(root, next));
  }
  unlinkSync(src);
  e.path = next;
  e.notes = `${e.notes ?? ''} / 원본 ${meta.width}x${meta.height} → ${w}x${h} webp`;
  writeManifest(root, m);
}

async function main(): Promise<void> {
  const m = readManifest(root);
  const kinds = option('kind')?.split(',');
  const pending = pendingCodexArt(root, m, kinds);

  if (args[0] === 'webp') {
    for (const id of args.slice(1)) console.log(`${id} → ${await toWebp(id)}`);
    return;
  }
  if (args[0] === 'list' || args.length === 0) {
    console.log(`그릴 차례 ${pending.ready.length}개:`);
    for (const e of pending.ready) console.log(`  ${e.id}  →  ${e.path}`);
    if (pending.waiting.length) {
      console.log(`기다리는 것 ${pending.waiting.length}개:`);
      for (const w of pending.waiting) console.log(`  ${w.entry.id}  (${w.reason})`);
    }
    return;
  }

  const ids = flag('all') ? pending.ready.map((e) => e.id) : args.filter((a) => !a.startsWith('--') && a !== option('kind') && a !== option('model'));
  if (ids.length === 0) {
    console.log('그릴 항목이 없습니다.');
    return;
  }
  const bin = flag('dry-run') ? 'codex' : findCodex();
  const logDir = join(root, 'art', '.codex-logs');
  mkdirSync(logDir, { recursive: true });
  const results: string[] = [];
  for (const [n, id] of ids.entries()) {
    const e = entry(readManifest(root), id);
    const refs = referencesFor(root, readManifest(root), e);
    const prompt = codexPrompt(e, refs);
    console.log(`\n[${n + 1}/${ids.length}] ${id}  (참고 그림: ${refs.join(', ') || '없음'})`);
    if (flag('dry-run')) {
      console.log(prompt);
      continue;
    }
    const out = join(logDir, `${id}.txt`);
    const r = spawnSync(
      bin,
      ['exec', '-C', root, '-s', 'workspace-write', '-m', MODEL, '-c', 'model_reasoning_effort="medium"', ...refs.flatMap((p) => ['-i', p]), '-o', out, prompt],
      { cwd: root, stdio: ['ignore', 'inherit', 'inherit'], timeout: 20 * 60 * 1000 },
    );
    writeManifest(root, readManifest(root)); // Codex가 적은 내 컴퓨터 경로를 지움 (공개 저장소)
    const after = entry(readManifest(root), id);
    const ok = r.status === 0 && after.status === 'generated' && fileExists(root, after.path);
    if (ok) await toWebp(id);
    const said = existsSync(out) ? readFileSync(out, 'utf8').trim().split(/\r?\n/).pop() : '';
    results.push(`${ok ? '완료' : '실패'}  ${id}  ${ok ? entry(readManifest(root), id).path : `(종료 코드 ${r.status ?? r.error?.message})`}  ${said ?? ''}`);
    if (!ok) break;
  }
  if (results.length) console.log(`\n결과\n${results.join('\n')}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
