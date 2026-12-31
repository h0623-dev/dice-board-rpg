import type { GameObjects, Scene } from 'phaser';
import { CLIP_FOOT, CLIP_HEAD, CLIP_LIMIT, CLIP_TAIL, canClip, clipArea, clipSize, clipTime, startClip, type Clip } from './clip';
import type { PortraitLayout } from './layout';
import { music } from './music';
import { sfx } from './sfx';
import { sendFileButton } from './sharePanel';
import { COLOR, button, fitText, text } from './theme';

export interface ClipControl {
  readonly on: boolean;
  start(): void;
  /** 그만 찍고 바로 보여 줌 */
  stop(): void;
  /** 판이 끝남: 결과까지 조금 더 담고 멈춤 */
  endSoon(): void;
}

/**
 * 판 영상 찍기 [제안 2026-12-30]: 찍는 동안 화면 맨 위 가운데에 「그만 찍기 · 0:12」 단추.
 * 저절로 멈췄을 때(판 끝 · 3분)는 두던 손을 막지 않게 창 대신 「찍은 영상 보기」 단추로 바뀜.
 */
export function clipControl(scene: Scene, o: { layout: Pick<PortraitLayout, 'top' | 'board'>; caption: () => string; body: () => string; /** 아래 칸 위쪽 끝 (그 아래는 담지 않음) */ floor: () => number; /** 찍기 시작·끝 (판의 단추를 숨기고 되살림) */ onChange: () => void; cover: (on: boolean) => void; toast: (msg: string) => void; depth: number }): ClipControl | null {
  if (!canClip()) return null;
  const W = scene.scale.width;
  let rec: ReturnType<typeof startClip> = null;
  let btn: GameObjects.Container | null = null;
  let endAt = CLIP_LIMIT;
  let shown = '';

  const badge = (label: string, run: () => void, color: number) => {
    if (shown === label) return;
    shown = label;
    btn?.destroy();
    btn = button(scene, W / 2 - 140, 8, label, run, { w: 280, h: 48, size: 19, align: 'center', color }).setDepth(o.depth);
  };
  const clear = () => {
    btn?.destroy();
    btn = null;
    shown = '';
    o.cover(false);
  };
  const open = (clip: Clip) => {
    clear();
    clipPanel(scene, clip, { ...o, body: o.body() });
  };
  const halt = (byHand: boolean) => {
    const r = rec;
    if (!r) return;
    rec = null;
    // 파일을 마무리하는 데 느린 기기는 몇 초 걸림
    badge('영상 마무리하는 중…', () => undefined, COLOR.subtle);
    o.onChange();
    r.stop().then(
      (clip) => {
        if (!scene.sys.isActive() && !scene.sys.isPaused()) return;
        if (byHand) open(clip);
        else badge('▶ 찍은 영상 보기', () => open(clip), 0x2f7d5a);
      },
      () => {
        clear();
        o.toast('영상을 만들지 못했어요. 다시 찍어 주세요.');
      },
    );
  };
  const watch = scene.time.addEvent({
    delay: 250,
    loop: true,
    callback: () => {
      if (!rec) return;
      const s = rec.seconds();
      if (s >= endAt) halt(false);
      else badge(`■ 그만 찍기 · ${clipTime(s)}`, () => halt(true), 0xb23a48);
    },
  });
  scene.events.once('shutdown', () => {
    watch.remove();
    rec?.cancel();
    rec = null;
  });

  return {
    get on() {
      return rec !== null;
    },
    start: () => {
      if (rec) return;
      clear();
      sfx.clack(scene, 0.8);
      rec = startClip(scene, clipArea(o.layout), o.caption, o.floor);
      if (!rec) return o.toast('이 브라우저에서는 영상을 찍을 수 없어요');
      endAt = CLIP_LIMIT;
      o.cover(true);
      badge(`■ 그만 찍기 · ${clipTime(0)}`, () => halt(true), 0xb23a48);
      o.onChange();
    },
    stop: () => halt(true),
    endSoon: () => {
      if (rec) endAt = Math.min(CLIP_LIMIT, rec.seconds() + CLIP_TAIL);
    },
  };
}

/** 찍은 영상을 되풀이해 보여 주고 보내기·저장하는 창. 보내지 않고 닫으면 한 번 되물음 */
function clipPanel(scene: Scene, clip: Clip, o: { layout: Pick<PortraitLayout, 'top' | 'board'>; body: string; toast: (msg: string) => void; depth: number }): void {
  const { width: W, height: H } = scene.scale;
  const area = clipArea(o.layout);
  const ph = area.h + CLIP_HEAD + CLIP_FOOT;
  const view = Math.min((H - 290) / ph, (W - 72) / area.w);
  const [vw, vh] = [area.w * view, ph * view];
  const h = vh + 240;
  const top = (H - h) / 2;
  const url = URL.createObjectURL(clip.blob);
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, H / 2, W - 24, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(o.depth);
  c.once('destroy', () => URL.revokeObjectURL(url));
  const by = top + 72 + vh + 18;
  const note = text(scene, W / 2, by + 122, '', 17, COLOR.muted).setOrigin(0.5);
  const say = (msg: string, color: string = COLOR.muted) => note.active && fitText(note.setScale(1).setColor(color).setText(msg), W - 72);
  let sent = false;
  let asked = false;
  const close = () => {
    if (sent || asked) return c.destroy();
    asked = true;
    say('아직 보내지 않았어요. 한 번 더 닫으면 영상이 지워져요', COLOR.gold);
  };
  shade.on('pointerdown', close);
  c.add([
    text(scene, 36, top + 38, '판 영상', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5),
    text(scene, 146, top + 40, `${clipTime(clip.seconds)} · ${clipSize(clip.blob.size)}`, 18, COLOR.ink).setOrigin(0, 0.5),
    button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }),
    scene.add.rectangle(W / 2, top + 72 + vh / 2, vw + 4, vh + 4, 0x000000).setStrokeStyle(2, COLOR.goldN),
    text(scene, W / 2, top + 72 + vh / 2, '영상을 여는 중…', 19, COLOR.muted).setOrigin(0.5),
  ]);
  // 미리보기도 게임 안에 그림 (소리는 빼고)
  const film = scene.add.video(W / 2, top + 72 + vh / 2);
  film.on('created', () => film.setDisplaySize(vw, vh));
  film.loadURL(url, true).play(true);
  const heard = sfx.enabled || music.level > 0 ? '미리보기는 소리 없이 보여요. 보낸 영상에는 게임 소리가 들어 있어요' : '게임 소리를 꺼 두어서 소리 없는 영상이에요';
  c.add([film, note, text(scene, W / 2, by + 92, heard, 17, COLOR.muted).setOrigin(0.5)]);
  sendFileButton(scene, c, Promise.resolve(clip.blob), {
    x: 36,
    y: by,
    w: W - 72,
    what: '영상',
    file: clip.name,
    body: o.body,
    toast: o.toast,
    say,
    ready: '영상은 이 기기 안에서만 만들어져요',
    onSent: () => (sent = true),
  });
}
