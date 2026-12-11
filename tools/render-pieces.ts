// 개발 도구: Tripo 3D 모델(GLB)을 체스맨 말 그림(512×512 PNG)으로 렌더해 보낸다. 저장 창구가 게임용 384×384 투명 webp로 줄여 저장.
// npm run dev 후 http://localhost:5173/tools/render-pieces.html
import type { Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DEFAULT_SETTINGS, rendererCanvas, renderPiece, testFigure, type RenderSettings } from './piece-render';

interface PieceRow {
  id: string;
  path: string;
  status: string;
  model: string | null;
  modelReady: boolean;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const settings: RenderSettings = { ...DEFAULT_SETTINGS };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map<string, Object3D>();
let current: { id: string | null; model: Object3D } | null = null;

function log(text: string): void {
  $('log').textContent = text;
}

// ─── 설정 폼 ───────────────────────────────────────────

function slider(key: 'yaw' | 'elevation' | 'outline' | 'key', label: string, min: number, max: number, step: number): void {
  const row = document.createElement('label');
  const input = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: String(step), value: String(settings[key]) });
  const out = document.createElement('output');
  out.textContent = String(settings[key]);
  input.addEventListener('input', () => {
    settings[key] = Number(input.value);
    out.textContent = input.value;
    redraw();
  });
  row.append(label, input, out);
  $('settings').append(row);
}

function frontSelect(): void {
  const row = document.createElement('label');
  const select = document.createElement('select');
  for (const v of ['+x', '-x', '+z', '-z'] as const) select.append(new Option(v, v, v === settings.front, v === settings.front));
  select.addEventListener('change', () => {
    settings.front = select.value as RenderSettings['front'];
    redraw();
  });
  row.append('모델 앞쪽 축', select, document.createElement('span'));
  $('settings').append(row);
}

// ─── 렌더 ─────────────────────────────────────────────

function show(model: Object3D, id: string | null): string {
  current = { id, model };
  const url = renderPiece(model, settings);
  const small = $<HTMLCanvasElement>('small').getContext('2d')!;
  small.clearRect(0, 0, 96, 96);
  small.drawImage(rendererCanvas(), 0, 0, 96, 96);
  return url;
}

function redraw(): void {
  if (current) show(current.model, current.id);
}

async function loadModel(row: PieceRow): Promise<Object3D> {
  const cached = models.get(row.id);
  if (cached) return cached;
  const gltf = await loader.loadAsync(`/${row.model}`);
  models.set(row.id, gltf.scene);
  return gltf.scene;
}

async function save(row: PieceRow): Promise<void> {
  const png = show(await loadModel(row), row.id);
  const res = await fetch('/__art/piece', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: row.id, png, settings }),
  });
  const body = (await res.json()) as { ok: boolean; path?: string; error?: string };
  if (!body.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  log(`저장: ${body.path}`);
}

// ─── 목록 ─────────────────────────────────────────────

async function refresh(): Promise<PieceRow[]> {
  const rows = (await (await fetch('/__art/pieces')).json()) as PieceRow[];
  const table = $('list');
  table.replaceChildren();
  for (const row of rows) {
    const tr = document.createElement('tr');
    const name = document.createElement('td');
    name.textContent = row.id.replace('chessman-piece-', '');
    const state = document.createElement('td');
    state.className = 'muted';
    state.textContent = row.modelReady ? row.status : '모델 없음';
    const actions = document.createElement('td');
    const view = Object.assign(document.createElement('button'), { textContent: '보기', className: 'secondary', disabled: !row.modelReady });
    view.onclick = () => run(async () => void show(await loadModel(row), row.id), `${row.id} 미리보기`);
    const store = Object.assign(document.createElement('button'), { textContent: '저장', disabled: !row.modelReady });
    store.onclick = () => run(async () => save(row).then(refresh).then(() => undefined), `${row.id} 저장`);
    actions.append(view, ' ', store);
    tr.append(name, state, actions);
    table.append(tr);
  }
  return rows;
}

async function run(task: () => Promise<void>, label: string): Promise<void> {
  log(`${label}…`);
  try {
    await task();
    if ($('log').textContent?.endsWith('…')) log(`${label} 완료`);
  } catch (err) {
    log(`${label} 실패: ${(err as Error).message}`);
  }
}

slider('yaw', '돌림 각도 (도)', -90, 90, 1);
slider('elevation', '내려다보는 각도 (도)', 0, 45, 1);
slider('outline', '외곽선 두께', 0, 0.012, 0.0005);
slider('key', '주광 세기', 0, 5, 0.1);
frontSelect();
$('stage').append(rendererCanvas());
$('test').onclick = () => run(async () => void show(testFigure(), null), '테스트 모형');
$('all').onclick = () =>
  run(async () => {
    const rows = (await refresh()).filter((r) => r.modelReady && (r.status === 'requested' || r.status === 'revise'));
    for (const row of rows) await save(row);
    await refresh();
    log(rows.length ? `${rows.length}개 저장 완료` : '렌더할 준비된 모델이 없습니다');
  }, '모두 렌더');
void run(async () => {
  await refresh();
  show(testFigure(), null);
}, '목록 불러오기');
