import type { GameObjects, Scene } from 'phaser';
import { dayKey } from '../rules';
import { assetId } from './assets';
import { battleArtUrls, canStoreArt, missingArt } from './battleArt';
import { calm, saverOn, setCalm, stayAwake } from './calm';
import { clipKind } from './clip';
import { appInstall, haptics, shareText } from './device';
import { nativeApp } from './nativeApp';
import { pingServer } from './net';
import { notify } from './notify';
import { PaceMeter, loadPace } from './pace';
import { browserOf, checkAdvice, checkLines, checkText, type Facts, type Mark } from './phoneCheck';
import { sfx } from './sfx';
import { shake } from './shake';
import { COLOR, button, fitText, text } from './theme';

/**
 * 휴대폰 점검 [제안 2026-12-30]: 이 기기에서 화면이 끊기는지, 어떤 기능이 되는지 한눈에.
 * 재는 것은 모두 이 기기 안에서만 하고, 결과는 「결과 보내기」를 누를 때만 나감. 줄과 조언은 phoneCheck.ts
 */
const SITE = 'https://h0623-dev.github.io/dice-board-rpg/';
const W0 = 680;
const ROW = 53;
/** 화면 빠르기를 재는 시간. 앞의 준비 시간은 세지 않음 (밀리초) */
const WARM = 500;
const RUN = 3500;
const RUNNERS = 24;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** 끝나지 않는 확인이 있어도 창이 멈추지 않게 */
const soon = <T>(p: Promise<T>, ms: number, other: T): Promise<T> => Promise.race([p.catch(() => other), wait(ms).then(() => other)]);

function storageWorks(): boolean {
  try {
    localStorage.setItem('dbr-pace-try', '1');
    localStorage.removeItem('dbr-pace-try');
    return true;
  } catch {
    return false;
  }
}

function shareKind(): Facts['share'] {
  if (nativeApp()) return 'file';
  if (typeof navigator.share !== 'function') return 'copy';
  try {
    return navigator.canShare?.({ files: [new File(['.'], '판.png', { type: 'image/png' })] }) ? 'file' : 'text';
  } catch {
    return 'text';
  }
}

async function gather(scene: Scene, fps: number): Promise<Facts> {
  const [server, left, est] = await Promise.all([
    pingServer(),
    canStoreArt() ? soon<string[] | null>(missingArt(), 4000, null) : null,
    navigator.storage?.estimate ? soon<StorageEstimate | null>(navigator.storage.estimate(), 3000, null) : null,
  ]);
  const all = battleArtUrls().length;
  const ctx = (scene.sound as unknown as { context?: AudioContext }).context;
  const denied = notify.supported && Notification.permission === 'denied';
  return {
    browser: browserOf(navigator.userAgent, navigator.maxTouchPoints > 0),
    fps,
    saver: saverOn(),
    calm: calm(),
    last: loadPace(),
    server,
    art: left ? { have: all - left.length, all } : null,
    offline: navigator.serviceWorker?.controller ? 'on' : navigator.serviceWorker ? 'soon' : 'none',
    storage: storageWorks(),
    used: est?.usage ?? null,
    sound: !sfx.enabled ? 'off' : ctx?.state === 'running' ? 'on' : 'blocked',
    buzz: haptics.supported,
    shake: shake.supported,
    alert: !notify.supported ? 'none' : notify.enabled ? 'on' : denied ? 'denied' : 'can',
    share: shareKind(),
    clip: clipKind(),
    app: appInstall.state,
    screen: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 },
  };
}

/** 표시: 됨 동그라미, 아쉬움 세모, 안 됨 가위표, 없음 줄 */
function sign(g: GameObjects.Graphics, mark: Mark, x: number, y: number): void {
  if (mark === 'good') g.lineStyle(4, 0x4fd18b).strokeCircle(x, y, 9);
  else if (mark === 'soso') g.lineStyle(4, 0xffc23d).strokeTriangle(x, y - 10, x - 11, y + 9, x + 11, y + 9);
  else if (mark === 'bad') g.lineStyle(4, 0xff6b5e).lineBetween(x - 9, y - 9, x + 9, y + 9).lineBetween(x + 9, y - 9, x - 9, y + 9);
  else g.lineStyle(4, 0x8a7355).lineBetween(x - 9, y, x + 9, y);
}

export function checkPanel(scene: Scene, changed: () => void): void {
  const { width: W, height: H } = scene.scale;
  const h = Math.min(H - 16, 1112);
  const top = Math.round((H - h) / 2);
  const x = (W - W0) / 2;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.75).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, H / 2, W - 12, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(60);
  const close = () => c.destroy();
  shade.on('pointerdown', close);
  c.add([
    text(scene, x + 8, top + 38, '휴대폰 점검', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5),
    button(scene, x + W0 - 100, top + 14, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }),
  ]);
  const body = scene.add.container(0, 0);
  c.add(body);

  const measure = async (): Promise<void> => {
    body.removeAll(true);
    const area = { x, y: top + 84, w: W0, h: h - 84 - 120 };
    body.add(scene.add.rectangle(area.x, area.y, area.w, area.h, 0x1c120a).setOrigin(0).setStrokeStyle(2, COLOR.brass));
    // 판에서처럼 말과 빛을 여럿 움직이며 잼
    const keys = scene.textures.getTextureKeys().filter((k) => k.startsWith('chessman-piece-'));
    const run = Array.from({ length: RUNNERS }, (_, i) => {
      const lane = i % 6;
      const y = area.y + (area.h / 6) * (lane + 0.92);
      const glow = scene.add.circle(0, y - 8, 34, 0xffb648, 0.16);
      const key = keys[(i * 7) % Math.max(1, keys.length)] ?? assetId.keyArt;
      const img = scene.add.image(0, y, key).setOrigin(0.5, 1).setDisplaySize(110, 110);
      body.add([glow, img]);
      return { img, glow, y, at: (i * 0.37) % 1, v: 0.1 + lane * 0.012 };
    });
    const label = text(scene, W / 2, area.y + area.h + 50, '', 24, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
    body.add(label);
    const meter = new PaceMeter();
    const t0 = performance.now();
    const step = () => {
      const now = performance.now();
      const t = now - t0;
      stayAwake();
      if (t >= WARM) meter.tick(now);
      for (const r of run) {
        const k = (r.at + (t / 1000) * r.v) % 1;
        const px = area.x + 50 + k * (area.w - 100);
        r.img.setPosition(px, r.y - Math.abs(Math.sin(t / 90 + r.at * 9)) * 9);
        r.glow.setPosition(px, r.y - 8);
      }
      label.setText(`화면 빠르기를 재는 중… ${Math.max(1, Math.ceil((WARM + RUN - t) / 1000))}`);
    };
    scene.events.on('update', step);
    const off = () => scene.events.off('update', step);
    c.once('destroy', off);
    await wait(WARM + RUN);
    off();
    if (!c.active) return;
    const fps = meter.fps;
    label.setText('나머지를 확인하는 중…');
    const facts = await gather(scene, fps);
    if (c.active) show(facts);
  };

  const show = (f: Facts): void => {
    body.removeAll(true);
    const lines = checkLines(f);
    const tip = checkAdvice(f);
    let y = top + 76;
    // 먼저 해 볼 것 하나
    body.add(scene.add.rectangle(x, y, W0, 76, 0x3d2a16).setOrigin(0).setStrokeStyle(2, COLOR.brass));
    const say = text(scene, x + 18, y + 38, tip.say, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    body.add(fitText(say, W0 - (tip.fix ? 170 : 36)));
    if (tip.fix)
      body.add(
        button(scene, x + W0 - 132, y + 12, '켜기', () => {
          setCalm(true);
          changed();
          show({ ...f, calm: true });
        }, { w: 120, h: 52, size: 19, align: 'center' }),
      );
    y += 90;
    const g = scene.add.graphics();
    lines.forEach((l, i) => {
      if (i % 2 === 0) body.add(scene.add.rectangle(x, y, W0, ROW, 0x000000, 0.22).setOrigin(0));
      const cy = y + ROW / 2;
      sign(g, l.mark, x + 24, cy);
      body.add(text(scene, x + 48, cy, l.label, 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      body.add(fitText(text(scene, x + 218, cy, l.value, 20, l.mark === 'none' ? COLOR.muted : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W0 - 232));
      y += ROW;
    });
    body.add(g);
    const by = top + h - 84;
    const note = text(scene, W / 2, by - 26, '결과는 「결과 보내기」를 누를 때만 이 기기 밖으로 나가요', 17, COLOR.muted).setOrigin(0.5);
    body.add(note);
    const half = (W0 - 12) / 2;
    body.add(button(scene, x, by, '다시 재기', () => void measure(), { w: half, h: 68, size: 22, align: 'center', color: COLOR.subtle }));
    body.add(
      button(
        scene,
        x + half + 12,
        by,
        '결과 보내기 ↗',
        () => {
          const day = dayKey(new Date());
          void shareText('굴려라 기사단 휴대폰 점검', checkText(lines, `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`), SITE).then((r) => {
            if (note.active && r !== 'shared') note.setText(r === 'copied' ? '글을 복사했어요. 붙여 넣어 보내세요' : '보내지 못했어요').setColor(COLOR.gold);
          });
        },
        { w: half, h: 68, size: 22, align: 'center', onRelease: true },
      ),
    );
  };
  void measure();
}
