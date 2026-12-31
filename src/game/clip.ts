// 판 영상 찍기 [제안 2026-12-30]: 게임 화면에서 판이 있는 자리만 골라 소리와 함께 영상 파일로 담음.
// 마이크는 쓰지 않고, 파일은 이 기기 안에서만 만들어짐. 창과 단추는 clipPanel.ts
import type { Scene } from 'phaser';
import { inAndroidApp } from './device';
import type { PortraitLayout, Rect } from './layout';
import { musicOut } from './music';
import { sfxOut } from './sfx';
import { FONT } from './theme';

/** 한 번에 찍는 가장 긴 시간 (초). 이보다 길면 파일이 커서 메신저로 보내기 어려움 */
export const CLIP_LIMIT = 180;
/** 판이 끝난 뒤 결과 창까지 담고 멈추는 시간 (초) */
export const CLIP_TAIL = 4;
/** 영상 위(게임 이름 · 맵과 턴)와 아래(주소) 띠 높이 */
export const CLIP_HEAD = 56;
export const CLIP_FOOT = 36;
const FPS = 30;
const SITE = 'h0623-dev.github.io/dice-board-rpg';

/** 앞에서부터 되는 것을 씀. 메신저와 아이폰에서 잘 열리는 것이 먼저 */
export const CLIP_TYPES = [
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
] as const;

export const clipType = (can: (type: string) => boolean): string | null => CLIP_TYPES.find(can) ?? null;
/** 파일 이름과 공유 창에는 꾸밈말을 뺀 종류만 */
export const clipFile = (type: string): { type: string; name: string } => (type.startsWith('video/mp4') ? { type: 'video/mp4', name: '굴려라-기사단-판.mp4' } : { type: 'video/webm', name: '굴려라-기사단-판.webm' });

/** 화면에서 영상에 담는 자리: 플레이어 줄과 판. 위쪽 단추 줄(그만 찍기 단추)과 아래 손패 자리는 뺌 */
export function clipArea(L: Pick<PortraitLayout, 'top' | 'board'>): Rect {
  const y = L.top.y + L.top.h;
  // 영상은 가로·세로가 짝수여야 함
  const even = (n: number) => Math.floor(n / 2) * 2;
  return { x: 0, y, w: even(L.board.w), h: even(L.board.y + L.board.h - y) };
}

export const clipTime = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
/** 파일 크기를 말로 (백만 바이트 = 1메가) */
export const clipSize = (bytes: number): string => (bytes < 100_000 ? '아주 작은 파일' : `약 ${bytes < 9_950_000 ? (bytes / 1_000_000).toFixed(1).replace(/\.0$/, '') : Math.round(bytes / 1_000_000)}메가`);

function bestType(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  return clipType((t) => MediaRecorder.isTypeSupported(t));
}

/** 이 기기에서 영상을 찍을 수 있나 (앱의 웹뷰는 파일을 보내거나 저장할 길이 없어 뺌) */
export const canClip = (): boolean => !inAndroidApp() && bestType() !== null;
/** 찍으면 어떤 파일이 되나 (휴대폰 점검). 찍을 수 없으면 null */
export const clipKind = (): 'mp4' | 'webm' | null => (!canClip() ? null : bestType()!.startsWith('video/mp4') ? 'mp4' : 'webm');

export interface Clip {
  blob: Blob;
  name: string;
  seconds: number;
}

let made = 0;

/**
 * 찍기 시작. 게임이 한 장면을 그릴 때마다 area만 보이지 않는 그림판에 옮겨 담음.
 * 다른 앱에 가 있는 동안은 멈췄다가 돌아오면 이어서 찍음. floor = 아래 칸 위쪽 끝 (그 아래는 가림)
 */
export function startClip(scene: Scene, area: Rect, caption: () => string, floor: () => number): { seconds: () => number; stop: () => Promise<Clip>; cancel: () => void } | null {
  const mime = bestType();
  const { game, textures } = scene;
  const key = `clip-${++made}`;
  const sheet = mime ? textures.createCanvas(key, area.w, area.h + CLIP_HEAD + CLIP_FOOT) : null;
  if (!mime || !sheet) return null;
  const canvas = sheet.getSourceImage() as HTMLCanvasElement;
  const g = sheet.context;
  const bottom = CLIP_HEAD + area.h;

  // 띠: 위에는 게임 이름과 맵·턴, 아래에는 주소
  const paintFoot = () => {
    g.fillStyle = '#24170e';
    g.fillRect(0, bottom, area.w, CLIP_FOOT);
    g.fillStyle = '#e9c46a';
    g.fillRect(0, bottom, area.w, 2);
    g.font = `bold 18px ${FONT}`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillText(`함께 굴려요 · ${SITE}`, area.w / 2, bottom + CLIP_FOOT / 2 + 1);
  };
  let said = '';
  const paintHead = (words: string) => {
    said = words;
    g.fillStyle = '#24170e';
    g.fillRect(0, 0, area.w, CLIP_HEAD);
    g.fillStyle = '#e9c46a';
    g.fillRect(0, CLIP_HEAD - 2, area.w, 2);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = `900 26px ${FONT}`;
    g.fillText('굴려라 기사단', 18, CLIP_HEAD / 2);
    const left = 18 + g.measureText('굴려라 기사단').width + 20;
    g.textAlign = 'right';
    g.font = `bold 19px ${FONT}`;
    g.fillStyle = '#fff3d6';
    g.fillText(words, area.w - 18, CLIP_HEAD / 2, area.w - 18 - left);
  };

  let last = 0;
  const frame = () => {
    const now = performance.now();
    if (now - last < 1000 / FPS - 6) return;
    last = now;
    const words = caption();
    if (words !== said) paintHead(words);
    // 실제 그림판은 휴대폰 해상도라 게임 좌표보다 클 수 있음 (sharp.ts)
    const k = game.canvas.width / game.scale.width;
    g.drawImage(game.canvas, area.x * k, area.y * k, area.w * k, area.h * k, 0, CLIP_HEAD, area.w, area.h);
    // 올라온 아래 칸(내 손패)은 담지 않음
    const cut = Math.max(0, area.y + area.h - Math.round(floor()));
    if (cut > 0) {
      g.fillStyle = '#24170e';
      g.fillRect(0, bottom - cut, area.w, cut);
    }
  };
  paintHead(caption());
  paintFoot();

  // 소리: 효과음과 음악을 스피커와 함께 영상으로도 보냄 (꺼 두었으면 소리 없는 영상)
  const stream = canvas.captureStream(FPS);
  const outs = [sfxOut(scene), musicOut()].filter((n) => n !== null);
  const mix = outs[0] ? (outs[0].context as AudioContext).createMediaStreamDestination() : null;
  if (mix) {
    outs.forEach((n) => n.connect(mix));
    mix.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  }

  const { type, name } = clipFile(mime);
  const parts: Blob[] = [];
  let rec: MediaRecorder;
  let ran = 0;
  let since = performance.now();
  const seconds = () => (ran + (since ? performance.now() - since : 0)) / 1000;
  const onSight = () => {
    if (rec.state === 'inactive') return;
    if (document.visibilityState === 'hidden' && since) {
      ran += performance.now() - since;
      since = 0;
      rec.pause();
    } else if (document.visibilityState === 'visible' && !since) {
      since = performance.now();
      rec.resume();
    }
  };
  let cleaned = false;
  const clean = () => {
    if (cleaned) return;
    cleaned = true;
    game.events.off('postrender', frame);
    document.removeEventListener('visibilitychange', onSight);
    stream.getTracks().forEach((t) => t.stop());
    if (mix) outs.forEach((n) => n.disconnect(mix));
    textures.remove(key);
  };
  try {
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_800_000, audioBitsPerSecond: 96_000 });
    rec.ondataavailable = (e) => e.data.size > 0 && parts.push(e.data);
    rec.start(1000);
  } catch {
    clean();
    return null;
  }
  game.events.on('postrender', frame);
  document.addEventListener('visibilitychange', onSight);

  return {
    seconds,
    stop: () =>
      new Promise((done, fail) => {
        const length = seconds();
        const finish = () => {
          clean();
          if (parts.length) done({ blob: new Blob(parts, { type }), name, seconds: length });
          else fail(new Error('담긴 장면이 없음'));
        };
        // 저장할 자리가 모자라 브라우저가 먼저 멈췄으면 그때까지 담긴 것을 줌
        if (rec.state === 'inactive') return finish();
        rec.onstop = finish;
        rec.stop();
      }),
    cancel: () => {
      if (rec.state !== 'inactive') rec.stop();
      clean();
    },
  };
}
