import type { GameObjects, Scene, Textures } from 'phaser';
import { ASSET_URLS } from './assets';
import { POSES } from './chessmanInfo';

/**
 * 전투 그림 나눠 받기 [제안 2026-12-30]
 * 동작 그림(달리기·한 방·뛰어오르기)과 전용 타격 그림은 게임 그림 용량의 70%인데 싸울 때만 보인다.
 * 그래서 처음에는 받지 않고, 판에 나오는 체스맨 것만 판이 시작될 때 받는다.
 * 아직 안 온 그림은 전투 화면이 서 있는 말 그림과 공용 효과로 대신한다 (BattleStage).
 */

/** 싸울 때만 쓰는 그림인지 (동작, 타격, 전투 배경) */
export const isBattleArt = (id: string): boolean => /^(chessman-pose|fx-hit|battle-bg|big-chessman-piece|big-keeper)-/.test(id);

/** 처음에 받지 않고 쓸 때 받는 그림인지: 전투 그림과 화면 배경, 머리말과 결말 그림, 크게 볼 때 쓰는 또렷한 그림 [제안 2026-12-31] */
export const isLateArt = (id: string): boolean => isBattleArt(id) || /^(screen-bg|ending|prologue|big)-/.test(id);

/** 전투 그림을 모두 받을 때의 용량 (메가). 시험이 실제 파일과 맞춰 봄 */
export const BATTLE_ART_MB = 31;

/**
 * 나중에 받는 그림을 그래픽 메모리에 올려 두는 양 (메가). 넘으면 오래 안 쓴 것부터 내림.
 * 한 싸움에 여섯 명이 나오면 풍경까지 60메가쯤 듦. 기기 메모리를 알려 주지 않는 휴대폰(아이폰)은 가운데로
 */
export const artRoom = (deviceMemory?: number): number => (deviceMemory === undefined ? 110 : deviceMemory <= 2 ? 50 : deviceMemory <= 4 ? 80 : 140);
const room = (): number => artRoom((navigator as unknown as { deviceMemory?: number }).deviceMemory);

/** 그림 한 장이 그래픽 메모리에서 차지하는 크기 (메가). 받기 전에는 종류로 어림 */
export const guessMb = (id: string): number => (id.startsWith('chessman-pose') ? 1.9 : id.startsWith('battle-bg') ? 11.4 : 1.3);
function sizeMb(textures: Textures.TextureManager, id: string): number {
  if (!textures.exists(id)) return guessMb(id);
  const { width, height } = textures.get(id).source[0];
  return (width * height * 4) / 1048576;
}

/** 체스맨(수문장은 keeper-…)의 전용 타격 그림 id */
export const hitArt = (key: string): string => `fx-hit-${key}`;

export const poseArt = (chessman: string): string[] => POSES.map((p) => `chessman-pose-${chessman}-${p.name}`);

/** 체스맨과 수문장이 싸울 때 쓰는 그림 id (겹치는 것은 한 번만) */
export function battleArtOf(chessmen: Iterable<string>, keepers: Iterable<string> = []): string[] {
  const out = new Set<string>();
  for (const c of chessmen) for (const id of [`big-chessman-piece-${c}`, ...poseArt(c), hitArt(c)]) out.add(id);
  for (const k of keepers) for (const id of [`big-keeper-${k}`, hitArt(`keeper-${k}`)]) out.add(id);
  return [...out];
}

/** 내려도 되는 그림: 오래 안 쓴 것(앞)부터, 남길 것(keep)은 빼고 모두 합쳐 limit메가 아래가 될 때까지 */
export function staleArt(used: readonly string[], keep: ReadonlySet<string>, limit: number, mb: (id: string) => number): string[] {
  let over = used.reduce((n, id) => n + mb(id), 0) - limit;
  return used.filter((id) => {
    if (over <= 0 || keep.has(id)) return false;
    over -= mb(id);
    return true;
  });
}

/** 판이 시작될 때 메모리에 올려 둘 것과, 받아만 두고 싸움이 시작되면 올릴 것으로 나눔 (앞에서부터 limit메가까지) */
export function splitArt(ids: readonly string[], limit: number): [now: string[], later: string[]] {
  let sum = 0;
  const cut = ids.findIndex((id) => (sum += guessMb(id)) > limit);
  return cut < 0 ? [[...ids], []] : [ids.slice(0, cut), ids.slice(cut)];
}

/** 받을 차례: 새로 찾은 것이 맨 앞 (싸움이 시작된 체스맨, 지금 펼친 도감). 이미 기다리던 것도 앞으로 옮김 */
export function bumpFront(queue: readonly string[], ids: readonly string[]): string[] {
  const now = new Set(ids);
  return [...now, ...queue.filter((id) => !now.has(id))];
}

/** 한꺼번에 받는 수. 판 도중에 받으므로 화면이 끊기지 않게 조금씩 */
const LANES = 4;
/** 최근에 찾은 차례 (뒤가 가장 최근) */
const used = new Set<string>();
/** 아직 받기 시작하지 않은 그림 */
let queue: string[] = [];
/** 받는 중인 그림 */
const busy = new Set<string>();
/** 그림을 기다리는 쪽 */
const waiting = new Map<string, (() => void)[]>();

function settle(id: string): void {
  const calls = waiting.get(id);
  waiting.delete(id);
  calls?.forEach((f) => f());
}

/** 빈 자리만큼 받기 시작. Phaser의 불러오기 대신 직접 받음: 화면 그리기를 기다리지 않고, 그림 풀기가 화면을 막지 않음 */
function pump(textures: Textures.TextureManager): void {
  while (busy.size < LANES && queue.length) {
    const id = queue.shift()!;
    busy.add(id);
    const img = new Image();
    img.src = ASSET_URLS.get(id)!;
    void img
      .decode()
      .then(() => void (textures.exists(id) || textures.addImage(id, img)))
      .catch(() => console.warn(`전투 그림을 받지 못함: ${id}`))
      .then(() => {
        busy.delete(id);
        settle(id);
        pump(textures);
      });
  }
}

/** 어느 장면에서든 화면 물체가 쓰고 있는 그림 */
export function shownArt(scene: Scene): Set<string> {
  const shown = new Set<string>();
  const look = (list: readonly GameObjects.GameObject[]): void => {
    for (const o of list) {
      const { texture, list: inner } = o as unknown as { texture?: { key: string }; list?: GameObjects.GameObject[] };
      if (texture) shown.add(texture.key);
      if (Array.isArray(inner)) look(inner);
    }
  };
  for (const s of scene.game.scene.scenes) look(s.children?.list ?? []);
  return shown;
}

/** 정한 양이 넘으면 오래 안 쓴 그림을 메모리에서 내림. 이제 쓸 것(ids)과 지금 보이는 것은 남김 */
export function trimArt(scene: Scene, ids: Iterable<string>): void {
  const { textures } = scene;
  const keep = new Set(ids);
  const list = [...used].filter((k) => textures.exists(k) || keep.has(k));
  const mb = (id: string): number => sizeMb(textures, id);
  if (!staleArt(list, keep, room(), mb).length) return;
  for (const id of shownArt(scene)) keep.add(id);
  for (const id of staleArt(list, keep, room(), mb)) {
    used.delete(id);
    textures.remove(id);
  }
}

/** 받아만 두는 차례 (새로 시작하면 앞의 것은 그만둠) */
let stashing = 0;
/** 그림을 이 기기에 받아만 둠. 메모리에는 올리지 않음 */
async function stash(ids: readonly string[]): Promise<void> {
  const mine = ++stashing;
  for (const id of ids) {
    if (mine !== stashing) return;
    await fetch(ASSET_URLS.get(id)!).then((r) => r.blob(), () => undefined);
  }
}

/** 판에 나올 그림: 앞의 것부터 메모리에 올리고, 넘치는 것은 받아만 두었다가 그 싸움이 시작될 때 올림 */
export function fetchMatchArt(scene: Scene, ids: readonly string[]): Promise<void> {
  const [now, later] = splitArt(ids.filter((id) => ASSET_URLS.has(id)), room());
  return fetchBattleArt(scene, now, true).then(() => void stash(later.filter((id) => !scene.textures.exists(id))));
}

/**
 * 전투 그림을 뒤에서 받음. 다 끝나면(못 받은 것이 있어도) 약속이 끝남 — 쓰는 쪽은 그림이 있는지 다시 확인.
 * tidy: 화면이 막 바뀌었을 때 켬. 오래 안 쓴 그림을 메모리에서 내리고, 기다리던 다른 그림은 그만둠
 */
export function fetchBattleArt(scene: Scene, ids: readonly string[], tidy = false): Promise<void> {
  const textures = scene.textures;
  const known = ids.filter((id) => ASSET_URLS.has(id));
  const now = new Set(known);
  for (const id of now) {
    used.delete(id);
    used.add(id);
  }
  if (tidy) {
    const drop = queue.filter((id) => !now.has(id));
    queue = queue.filter((id) => now.has(id));
    drop.forEach(settle);
    trimArt(scene, now);
  }
  const need = [...now].filter((id) => !textures.exists(id));
  if (!need.length) return Promise.resolve();
  const all = need.map((id) => new Promise<void>((done) => void waiting.set(id, [...(waiting.get(id) ?? []), done])));
  queue = bumpFront(queue, need.filter((id) => !busy.has(id)));
  pump(textures);
  return Promise.all(all).then(() => undefined);
}

/**
 * 화면 배경을 미리 받아 이 기기에 둠 (메모리에는 올리지 않음). 처음 화면이 다 뜬 뒤 한가할 때 한 번.
 * 데이터 아끼기를 켠 휴대폰에서는 하지 않음
 */
export async function warmScreens(): Promise<void> {
  if ((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  for (const [id, url] of ASSET_URLS) if (id.startsWith('screen-bg-')) await fetch(url).then((r) => r.blob(), () => undefined);
}

/** 전투 그림의 주소 모두 (설정 「전투 그림 미리 받기」) */
export const battleArtUrls = (): string[] => [...ASSET_URLS].filter(([id]) => isBattleArt(id)).map(([, url]) => new URL(url, document.baseURI).href);

/** 저장해 둘 수 있는 곳인지: 서비스 워커가 받은 그림을 이 기기에 저장함 (배포판만) */
export const canStoreArt = (): boolean => typeof caches !== 'undefined' && !!navigator.serviceWorker?.controller;

/** 아직 이 기기에 없는 전투 그림의 주소 */
export async function missingArt(): Promise<string[]> {
  const urls = battleArtUrls();
  const hits = await Promise.all(urls.map((u) => caches.match(u, { ignoreVary: true })));
  return urls.filter((_, i) => !hits[i]);
}

/** 없는 그림을 받아 이 기기에 저장 (화면에 올리지는 않음). 반환: 못 받은 수 */
export async function storeArt(urls: readonly string[], onStep: (done: number) => void): Promise<number> {
  const queue = [...urls];
  let done = 0;
  let failed = 0;
  const work = async (): Promise<void> => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      const ok = await fetch(u).then((r) => (r.ok ? r.blob().then(() => true) : false), () => false).catch(() => false);
      if (!ok) failed++;
      onStep(++done);
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  return failed;
}
